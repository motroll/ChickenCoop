package main

import (
	"encoding/json"
	"net/http/httptest"
	"path/filepath"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestArenaOwnershipAndRetries(t *testing.T) {
	s, err := openServer(filepath.Join(t.TempDir(), "arena.json"))
	if err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return time.Date(2026, 12, 19, 1, 0, 0, 0, time.UTC) }
	s.roll = func() int { return 25 }
	register := func() response {
		token := ""
		// A valid but entirely client-supplied preview of a rare flock grants nothing.
		out, err := s.handle(request{Token: &token, Progress: &Progress{Level: 6, NestLevel: 1, Discovered: []string{"common", "diamond"}}, Postcard: &Postcard{Guards: [][4]int{}, Birds: 1, Rare: 1, Flock: []int{0, 0, 0, 1, 0, 0, 0, 0}}})
		if err != nil {
			t.Fatal(err)
		}
		return out.(response)
	}
	a, b, c := register(), register(), register()
	order := func(p response, target *response) Move {
		rev, own, id := 0, 0, ""
		action := "arenaPost"
		inv := p.Arena.Inventory
		pick := &ArenaPick{Bird: inv.Birds[0].ID, Parts: []string{inv.Parts[0].ID, "", "", ""}, Skills: []int{0, 1}}
		if p.Arena.Self != nil {
			own = p.Arena.Self.Revision
		}
		if target != nil {
			action = "arenaFight"
			id = target.Mine.ID
			rev = target.Arena.Self.Revision
			pick = nil
		}
		return Move{Action: action, Target: &id, Revision: &rev, Seq: p.Seq + 1, Arena: &ArenaOrder{Day: p.Mine.Day, Actor: p.Mine.ID, Own: own, Pick: pick}}
	}
	move := func(p response, m Move, want bool) response {
		t.Helper()
		raw, _ := json.Marshal(m)
		got := post(t, s, p.Token, string(raw))
		if got.Result == nil || got.Result.OK != want {
			t.Fatalf("%s: %+v", m.Action, got.Result)
		}
		return got
	}
	for _, modify := range []func(*ArenaOrder){
		func(o *ArenaOrder) { o.Actor = b.Mine.ID },
		func(o *ArenaOrder) { o.Pick.Bird = b.Arena.Inventory.Birds[0].ID },
		func(o *ArenaOrder) { o.Pick.Bird = a.Mine.ID + "/b4" },
		func(o *ArenaOrder) { o.Pick.Parts[0] = b.Arena.Inventory.Parts[0].ID },
		func(o *ArenaOrder) { o.Pick.Parts[0] = a.Mine.ID + "/p0/3" },
		func(o *ArenaOrder) { o.Pick.Parts[1] = o.Pick.Parts[0] },
		func(o *ArenaOrder) { o.Pick.Parts = append(o.Pick.Parts, "") },
		func(o *ArenaOrder) { o.Pick.Skills = []int{2} },
		func(o *ArenaOrder) { o.Pick.Skills = []int{0, 0} },
		func(o *ArenaOrder) { o.Pick.Skills = []int{0, 1, 2} },
		func(o *ArenaOrder) { o.Training = 40 },
		func(o *ArenaOrder) { o.Attack = 3 },
	} {
		m := order(a, nil)
		modify(m.Arena)
		a = move(a, m, false)
		if a.Arena.Self != nil || len(a.Arena.Rows) != 0 || a.Arena.Inventory.Training != 0 {
			t.Fatal("rejected pick changed ledger")
		}
	}
	m := order(a, nil)
	payload, _ := json.Marshal(request{Token: &a.Token, Move: &m})
	for _, extra := range []string{`"mutation":"king"`, `"talent":"phoenix"`, `"gear":[3,3,3,3]`, `"love":100`, `"bosses":10`, `"won":true`, `"points":450`, `"entry":{}`, `"Skills":[1]`} {
		raw := strings.Replace(string(payload), `"pick":{`, `"pick":{`+extra+`,`, 1)
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("POST", "/village", strings.NewReader(raw)))
		if !strings.Contains(w.Body.String(), `"error"`) || s.users[digest(a.Token)].Seq != a.Seq {
			t.Fatalf("accepted %s", extra)
		}
	}
	if strictArenaJSON([]byte(strings.Replace(string(payload), `"skills":[0,1]`, `"skills":[null,1]`, 1))) {
		t.Fatal("null skill mapped to a valid skill")
	}
	a = move(a, m, true)
	a = move(a, m, true)
	same := order(a, nil)
	same.Arena.Pick.Skills = []int{1, 0}
	a = move(a, same, false)
	if a.Arena.Self.Revision != 1 || a.Arena.Self.Entry.Mutation != "" || a.Arena.Self.Entry.Talent != "brave" {
		t.Fatal("duplicate or forged publication")
	}
	b = move(b, order(b, nil), true)
	c = move(c, order(c, &b), false) // unregistered attacker
	forged := order(a, &b)
	forged.Arena.Actor = c.Mine.ID
	a = move(a, forged, false)
	forged = order(a, &b)
	forged.Arena.Pick = b.Arena.Self.Pick
	a = move(a, forged, false)
	forged = order(a, nil)
	*forged.Target = b.Mine.ID
	a = move(a, forged, false)
	a = move(a, order(a, &a), false)
	if a.Arena.Remaining != 5 || len(s.users[digest(b.Token)].Arena.Reports) != 0 {
		t.Fatal("unauthorized attack changed defence")
	}
	fight := order(a, &b)
	raw, _ := json.Marshal(fight)
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			out := post(t, s, a.Token, string(raw))
			if !out.Result.OK || out.Arena.Remaining != 4 {
				t.Error("lost original receipt")
			}
		}()
	}
	wg.Wait()
	attacker, defender := s.users[digest(a.Token)], s.users[digest(b.Token)]
	if attacker.Ledger.Training != 1 || defender.Ledger.Training != 0 || len(attacker.Arena.Reports) != 1 || len(defender.Arena.Reports) != 1 || attacker.Arena.Wins+defender.Arena.Wins != 1 {
		t.Fatal("duplicate settlement")
	}
}

func TestArenaLedgerProgressAndMigration(t *testing.T) {
	p := newPlayer("1001", 21000)
	p.Ledger.attend(21000)
	for day := 21001; day <= 21050; day++ {
		p.Ledger.attend(day)
		p.Ledger.attend(day)
		if p.Ledger.Training != min(40, day-21000) {
			t.Fatal("daily award not bounded")
		}
	}
	inv := inventory(p.Farm.ID, p.Ledger.Training)
	pick := &ArenaPick{Bird: inv.Birds[4].ID, Parts: make([]string, 4), Skills: []int{2, 3}}
	for i, g := range inv.Parts {
		pick.Parts[i] = g.ID
	}
	e, ok := inv.resolve(pick, 2)
	if !ok || e.Trait == nil || *e.Trait < 0 || *e.Trait > 2 || e.Mutation != "king" || e.Talent != "phoenix" || !reflect.DeepEqual(e.Gear, []int{3, 3, 3, 3}) || e.Love != 100 || e.Waves != 125 || e.Bosses != 10 {
		t.Fatal("legitimate max loadout unavailable")
	}
	p.Arena = &ArenaState{Entry: e, Training: 40, Pick: pick, Revision: 1, Season: 1}
	token := strings.Repeat("a", 64)
	db := database{digest(token): p}
	if err := validate(db); err != nil {
		t.Fatal(err)
	}
	p.Arena.Entry.Love = 99
	if validate(db) == nil {
		t.Fatal("altered entry accepted")
	}
	p.Arena.Pick = nil
	p.Arena.Points = 999
	p.Arena.Wins = 40
	s := newServer()
	s.file = filepath.Join(t.TempDir(), "old.json")
	s.users = db
	s.now = func() time.Time { return time.Date(2027, 1, 22, 0, 0, 0, 0, time.UTC) }
	out := post(t, s, token, "null")
	if out.Arena.Self != nil || len(out.Arena.Rows) != 0 || out.Mine.Champion != 0 || s.users[digest(token)].Retired == nil {
		t.Fatal("v1 lineup remained eligible")
	}
}
