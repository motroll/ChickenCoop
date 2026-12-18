package main

import (
	"fmt"
	"path/filepath"
	"testing"
	"time"
)

func TestTracks(t *testing.T) {
	file := filepath.Join(t.TempDir(), "v.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 16, 15, 59, 0, 0, time.UTC)
	s.now = func() time.Time { return now }
	s.roll = func() int { return 0 }
	victim := post(t, s, "", "null")
	for range 3 {
		post(t, s, "", "null")
	}
	thief := post(t, s, "", "null")
	post(t, s, thief.Token, `{"action":"steal","target":"1001","revision":0,"seq":1}`)
	read := func() response { return post(t, s, victim.Token, "null") }
	y := read()
	if len(y.Pursuit) != 1 || y.Pursuit[0].ID != thief.Mine.ID || len(y.Neighbors) != 3 || y.Mine.Hens != 2 {
		t.Fatal("missing cross-page pursuit")
	}
	revenge := func(seq, rev int) response {
		return post(t, s, victim.Token, fmt.Sprintf(`{"action":"revenge","target":"1005","revision":%d,"seq":%d}`, rev, seq))
	}
	if revenge(1, 0).Result.OK || len(read().Pursuit) != 1 {
		t.Fatal("stale revision spent footprint")
	}
	s.roll = func() int { return 74 }
	win := revenge(2, 1)
	if !win.Result.OK || win.Mine.Hens != 3 || len(win.Pursuit) != 0 {
		t.Fatal("revenge should succeed")
	}
	s, err = openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return now }
	if !revenge(2, 1).Result.OK || revenge(3, 2).Result.OK || read().Mine.Hens != 3 {
		t.Fatal("receipt did not survive restart")
	}
	if other := post(t, s, thief.Token, "null"); other.Mine.Hens != 3 || len(other.Pursuit) != 0 || other.Mine.Losses != 1 {
		t.Fatal("counter chain")
	}
	s.roll = func() int { return 0 }
	second := post(t, s, "", "null")
	post(t, s, second.Token, fmt.Sprintf(`{"action":"steal","target":"1001","revision":%d,"seq":1}`, read().Mine.Revision))
	if len(read().Pursuit) != 1 {
		t.Fatal("second footprint")
	}
	now = now.Add(time.Minute)
	if len(read().Pursuit) != 0 {
		t.Fatal("footprint survived midnight")
	}
}

func TestHotPursuit(t *testing.T) {
	file := filepath.Join(t.TempDir(), "tracks.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 14, 10, 0, 0, 0, time.UTC)
	s.now = func() time.Time { return now }
	s.roll = func() int { return 0 }
	owner := post(t, s, "", "null")
	a := post(t, s, "", "null")
	b := post(t, s, "", "null")
	post(t, s, a.Token, `{"action":"steal","target":"1001","revision":0,"seq":1}`)
	now = now.Add(time.Second)
	post(t, s, b.Token, `{"action":"steal","target":"1001","revision":1,"seq":1}`)
	s, err = openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return now }
	s.roll = func() int { return 89 }
	now = now.Add(1799 * time.Second)
	claim := func(seq int, target string, hot bool) response {
		return post(t, s, owner.Token, fmt.Sprintf(`{"action":"revenge","target":"%s","revision":1,"seq":%d,"hot":%t}`, target, seq, hot))
	}
	old := claim(1, "1002", true)
	if old.Result.OK || len(old.Pursuit) != 2 || old.Mine.Rice != 30 || len(old.Mine.Incidents) != 2 || old.Mine.Incidents[0].At != old.ServerTime-1799 {
		t.Fatal("expired bonus consumed a track or rice")
	}
	win := claim(2, "1003", true)
	if !win.Result.OK || win.Mine.Hens != 2 || len(win.Pursuit) != 1 {
		t.Fatal("fresh bonus failed")
	}
	now = now.Add(time.Minute)
	if !claim(2, "1003", true).Result.OK || claim(3, "1003", true).Result.OK {
		t.Fatal("retry or duplicate")
	}
	normal := claim(4, "1002", false)
	if !normal.Result.OK || normal.Mine.Hens != 2 || normal.Mine.Rice != 22 || len(normal.Pursuit) != 0 || len(normal.Mine.Incidents) != 2 {
		t.Fatal("ordinary pursuit or replay history")
	}
	now = now.Add(24 * time.Hour)
	if len(post(t, s, owner.Token, "null").Mine.Incidents) != 0 {
		t.Fatal("overnight history")
	}
}

func TestVillageScoresAndRaid(t *testing.T) {
	file := filepath.Join(t.TempDir(), "db.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 19, 15, 59, 0, 0, time.UTC)
	s.now = func() time.Time { return now }
	card := &Postcard{Birds: 3, Flock: []int{1, 0, 0, 1, 0, 1, 0, 0}, Rare: 1, Guards: [][4]int{{7, 0, 0, 5}, {4, 100, 0, 5}, {5, 200, 0, 5}}}
	if card.value() != 175 {
		t.Fatal("breed or age weights")
	}
	invalid := *card
	invalid.Birds = 2
	if invalid.valid() {
		t.Fatal("inconsistent flock accepted")
	}
	join := func() response {
		token := ""
		out, err := s.handle(request{Token: &token, Postcard: card, Progress: &Progress{Level: 1, NestLevel: 1, Discovered: []string{"common"}}})
		if err != nil {
			t.Fatal(err)
		}
		r := out.(response)
		if r.Ranking[0].Power != 1245 || r.Ranking[0].Value != 20 || r.Ranking[0].Preview.Rare != 0 {
			t.Fatal("wrong score")
		}
		return r
	}
	a, b, c := join(), join(), join()
	attack := func(r response) response {
		m := fmt.Sprintf(`{"action":"raid","seq":%d,"target":"%d","revision":%d}`, r.Seq+1, r.Weekly.Weak, r.Weekly.Day)
		return post(t, s, r.Token, m)
	}
	first := attack(a)
	if !first.Result.OK || first.Weekly.Left != 2 || first.Weekly.Damage != a.Weekly.Hits[a.Weekly.Weak] || first.Mine.Rice != 30+first.Weekly.Damage/20 {
		t.Fatal("bad first strike")
	}
	if again := attack(a); again.Weekly.Left != 2 || again.Mine.Rice != first.Mine.Rice {
		t.Fatal("duplicate raid")
	}
	a = attack(attack(first))
	if a.Mine.Hens != 4 || attack(a).Result.OK {
		t.Fatal("personal prize or daily cap")
	}
	b = attack(attack(attack(b)))
	if b.Weekly.Total != 2*a.Weekly.Damage || b.Mine.Hens != 4 {
		t.Fatal("shared HP")
	}
	c = attack(attack(c))
	if c.Weekly.Total < raidHP || c.Mine.Hens != 5 {
		t.Fatal("first clear")
	}
	s, err = openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return now }
	if r := post(t, s, a.Token, "null"); r.Mine.Hens != 5 || r.Weekly.Total != c.Weekly.Total || len(r.Weekly.Leaders) != 3 {
		t.Fatal("offline prize")
	}
	if d := attack(join()); d.Mine.Hens != 5 {
		t.Fatal("late participant")
	}
	now = now.Add(time.Minute)
	if stale := attack(c); stale.Result.OK || stale.Weekly.Left != 3 || stale.Weekly.Total == 0 {
		t.Fatal("stale day")
	}
	now = now.Add(24 * time.Hour)
	if w := post(t, s, a.Token, "null").Weekly; w.Damage != 0 || w.Total != 0 || w.Left != 3 || w.Kind == a.Weekly.Kind {
		t.Fatal("Monday reset")
	}
}

func TestVillageSquadsIgnoreLocalSnapshots(t *testing.T) {
	s, err := openServer(filepath.Join(t.TempDir(), "v.json"))
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 17, 6, 0, 0, 0, time.UTC)
	s.now = func() time.Time { return now }
	a := post(t, s, "", "null")
	b := post(t, s, "", "null")
	card := &Postcard{Guards: [][4]int{{7, 0, 0, 5}, {4, 100, 0, 5}, {5, 200, 0, 5}}}
	backup := &Progress{Level: 2, NestLevel: 1, BestWave: 3, Discovered: []string{"common"}}
	req := request{Token: &a.Token, Postcard: card, Progress: backup}
	out, err := s.handle(req)
	if err != nil {
		t.Fatal(err)
	}
	w := out.(response).Weekly
	if w.Hits != b.Weekly.Hits || w.Base != b.Weekly.Base {
		t.Fatal("postcard changed squad strength")
	}
	team := fmt.Sprint(w.Weak)
	req.Move = &Move{Seq: 1, Action: "raid", Target: &team, Revision: &w.Day}
	req.Progress = &Progress{Level: 3, NestLevel: 1, BestWave: 20, Discovered: []string{"common"}}
	req.Postcard = &Postcard{Guards: [][4]int{}}
	for range 2 {
		result, err := s.handle(req)
		if err != nil {
			t.Fatal(err)
		}
		r := result.(response)
		if !r.Result.OK || r.Weekly.Damage != w.Hits[w.Weak] || r.Weekly.Left != 2 || r.Mine.Rice != 30+w.Hits[w.Weak]/20 {
			t.Fatal("incorrect strike or replay")
		}
		if r.Progress.BestWave != 3 || !sameCard(s.users[digest(a.Token)].Postcard, card) {
			t.Fatal("action changed backup or preview")
		}
	}
	now = now.Add(24 * time.Hour)
	tomorrow := post(t, s, b.Token, "null").Weekly
	for i, base := range w.Base {
		if tomorrow.Base[i] != w.Base[(i+1)%3] || base < 200 || base > 220 {
			t.Fatal("daily squad rotation")
		}
	}
}
