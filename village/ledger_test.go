package main

import (
	"fmt"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestFarmMigrationAndOrders(t *testing.T) {
	file := filepath.Join(t.TempDir(), "farm.json")
	now := time.Date(2026, 12, 20, 3, 0, 0, 0, time.UTC)
	day := int((now.Unix() + 28800) / 86400)
	token := strings.Repeat("b", 64)
	old := newPlayer("1001", day)
	old.Postcard = &Postcard{Guards: [][4]int{}, Season: 1, Points: 1580, Birds: 999, Rare: 999, Flock: []int{0, 0, 0, 999, 0, 0, 0, 0}}
	old.Progress = &Progress{Level: 30, NestLevel: 7, Discovered: []string{"common", "diamond"}}
	if err := persist(file, database{digest(token): old}); err != nil {
		t.Fatal(err)
	}
	open := func() *server {
		s, err := openServer(file)
		if err != nil {
			t.Fatal(err)
		}
		s.now = func() time.Time { return now }
		s.roll = func() int { return 99 }
		return s
	}
	s := open()
	v, err := s.handle(request{Token: &token, Postcard: old.Postcard, Progress: old.Progress})
	if err != nil {
		t.Fatal(err)
	}
	start := v.(response)
	if start.Account.Gold != 120 || start.Account.Hatch != 0 || start.Ranking[0].Score != 0 || start.Ranking[0].Value != 20 || start.Ranking[0].Preview.Points != 0 || start.Progress.Level != 30 {
		t.Fatal("legacy data crossed trust boundary or backup lost")
	}
	order := func(action, id string, seq, d int) string {
		return fmt.Sprintf(`{"action":%q,"target":%q,"revision":%d,"seq":%d}`, action, id, d, seq)
	}
	legal := order("farmHatch", "1001", 1, day)
	for _, extra := range []string{`,"gold":1`, `,"tier":5`, `,"gear":[5]`, `,"mutation":"king"`, `,"seq":1`, `,"Target":"1001"`, `,"arena":null`, `,"points":1000`} {
		bad := strings.TrimSuffix(legal, "}") + extra + "}"
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("POST", "/village", strings.NewReader(fmt.Sprintf(`{"token":%q,"move":%s}`, token, bad))))
		if !strings.Contains(w.Body.String(), `"error"`) || s.users[digest(token)].Seq != 0 {
			t.Fatal("accepted asset override", extra)
		}
	}
	m := Move{Action: "farmHatch", Seq: 1, Target: &old.Farm.ID, Revision: &day}
	if x, _ := s.handle(request{Token: &token, Move: &m, Postcard: old.Postcard}); x == nil || s.users[digest(token)].Seq != 0 {
		t.Fatal("mixed snapshots")
	}
	s.file = filepath.Join(file, "invalid")
	if _, err := s.handle(request{Token: &token, Move: &m}); err == nil || s.users[digest(token)].Account != start.Account {
		t.Fatal("failed commit leaked")
	}
	s.file = file
	var wg sync.WaitGroup
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			v, err := s.handle(request{Token: &token, Move: &m})
			if err != nil || v.(response).Account.Birds[5] != 1 {
				t.Error("concurrent delivery")
			}
		}()
	}
	wg.Wait()
	s = open()
	r := post(t, s, token, legal)
	if !r.Result.OK || r.Account.Gold != 30 || r.Account.Points != 15 || r.Account.Hatch != 1 || r.Ranking[0].Value != 80 {
		t.Fatal("lost receipt after restart")
	}
	for i, o := range []string{order("farmGold", "1001", 2, day), order("farmForge", "1002", 3, day), order("farmHatch", "1001", 4, day-1)} {
		got := post(t, s, token, o)
		if got.Result.OK || got.Account != r.Account || got.Seq != i+2 {
			t.Fatal("balance, owner or stale day", i)
		}
	}
	now = now.Add(48*time.Hour + 119*time.Second)
	r = post(t, s, token, "null")
	if r.Account.Gold != 30+240*7 || r.Account.Points != 30 || r.Tier != 1 {
		t.Fatal("offline cap or tier", r.Account)
	}
	if post(t, s, token, "null").Account != r.Account {
		t.Fatal("offline window harvested twice")
	}
	now = now.Add(time.Second)
	next := post(t, s, token, "null")
	if next.Account.Gold != r.Account.Gold+7 || next.Account.Points != 30 {
		t.Fatal("fraction or daily limit")
	}
	now = now.Add(-time.Hour)
	if post(t, s, token, "null").Account != next.Account {
		t.Fatal("clock rollback")
	}
	if err := persist(file, s.users); err != nil {
		t.Fatal(err)
	}
	s.users[digest(token)].Account.Gear[0] = 1
	if validate(s.users) == nil {
		t.Fatal("invalid ledger loaded")
	}
}

func TestFarmSeasonAwardsAndPity(t *testing.T) {
	p := newPlayer("1001", seasonEpoch)
	l := &p.Account
	for i := 0; i < 28; i++ {
		day := seasonEpoch + i
		l.sync(int64(day)*86400, day)
		m := Move{Target: &p.Farm.ID, Revision: &day, Action: "farmHatch"}
		if !p.order(m, day, func() int { return 0 }).OK {
			t.Fatal("failed hatch")
		}
		if i == 11 && (l.Birds[5] != 1 || l.Pity != 0) {
			t.Fatal("king guarantee")
		}
		if i > 0 {
			m.Action = "farmForge"
			if !p.order(m, day, func() int { return 0 }).OK {
				t.Fatal("failed forge")
			}
		}
		for j := 0; j < 3; j++ {
			l.award(farmDuel)
			l.award(farmRaid)
		}
		if !l.valid() {
			t.Fatal("unbalanced ledger")
		}
	}
	if l.Points != 1580 || farmTier(l.Points) != 5 || l.Prizes != 2 || l.Gear[46] != 1 || l.Gear[47] != 1 {
		t.Fatal("season prizes", l)
	}
	next := seasonEpoch + 28
	l.sync(int64(next)*86400, next)
	if l.Points != 15 || l.Season != 2 || l.Prizes != 2 || l.Hatch != 28 || !l.valid() {
		t.Fatal("season reset lost inventory")
	}
}
