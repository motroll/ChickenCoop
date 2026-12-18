package main

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestArenaOfflineAndSeason(t *testing.T) {
	path := filepath.Join(t.TempDir(), "league.json")
	now := time.Date(2026, 12, 18, 4, 0, 0, 0, time.UTC)
	open := func() *server {
		s, err := openServer(path)
		if err != nil {
			t.Fatal(err)
		}
		s.now = func() time.Time { return now }
		s.roll = func() int { return 25 }
		return s
	}
	s := open()
	register := func() response {
		token := ""
		v, err := s.handle(request{Token: &token, Progress: &Progress{Level: 6, NestLevel: 1, Discovered: []string{"common"}}, Postcard: &Postcard{Guards: [][4]int{}, Flock: []int{1, 0, 0, 0, 0, 0, 0, 0}, Birds: 1}})
		if err != nil {
			t.Fatal(err)
		}
		return v.(response)
	}
	day := func() int { return int((now.Unix() + 8*3600) / 86400) }
	order := func(p response, action string, e *ArenaEntry, target response) Move {
		rev, own := 0, 0
		if target.Arena.Self != nil {
			rev = target.Arena.Self.Revision
		}
		if p.Arena.Self != nil {
			own = p.Arena.Self.Revision
		}
		return Move{Action: action, Seq: p.Seq + 1, Revision: &rev, Target: &target.Mine.ID, Arena: &ArenaOrder{Day: day(), Own: own, Entry: e, Attack: 0}}
	}
	send := func(p response, m Move, success bool) response {
		t.Helper()
		raw, _ := json.Marshal(m)
		out := post(t, s, p.Token, string(raw))
		if out.Result == nil || out.Result.OK != success {
			t.Fatalf("unexpected %s: %+v", m.Action, out.Result)
		}
		return out
	}
	entry := ArenaEntry{Breed: "common", Gear: []int{0, 0, 0, 0}, Tactic: 1}
	strong := ArenaEntry{Breed: "common", Talent: "brave", Gear: []int{3, 3, 3, 3}, Skills: []int{0, 1}, Tactic: 2}
	publish := func(p response, e *ArenaEntry) response { return send(p, order(p, "arenaPost", e, response{}), true) }
	a, b := register(), register()
	for _, bad := range []ArenaEntry{{Breed: "diamond", Gear: entry.Gear}, {Breed: "common", Gear: []int{0, 0, 0, 4}}, {Breed: "common", Gear: entry.Gear, Skills: []int{1, 1}}, {Breed: "common", Gear: entry.Gear, Tactic: 3}, {Breed: "common", Gear: entry.Gear, Mutation: "king"}} {
		a = send(a, order(a, "arenaPost", &bad, response{}), false)
	}
	a = publish(a, &strong)
	b = publish(b, &entry)
	stale := order(a, "arenaFight", nil, b)
	b = publish(b, &entry)
	a = send(a, stale, false)
	a = send(a, order(a, "arenaFight", nil, a), false)
	a = send(a, order(a, "arenaReturn", nil, b), false)
	if a.Arena.Remaining != 5 {
		t.Fatal("invalid move took a battle")
	}
	s = open() // Nobody has logged in, both lineups must survive.
	m := order(a, "arenaFight", nil, b)
	s.file = filepath.Join(t.TempDir(), "missing", "bad.json")
	if _, err := s.handle(request{Token: &a.Token, Move: &m}); err == nil {
		t.Fatal("expected failed commit")
	}
	if s.users[digest(a.Token)].Arena.Points != 0 || len(s.users[digest(b.Token)].Arena.Claims) != 0 {
		t.Fatal("failed commit leaked scores or revenge rights")
	}
	s.file = path
	a = send(a, m, true)
	s = open()
	a = send(a, m, true)
	if a.Arena.Remaining != 4 || a.Arena.Self.Points != 25 || len(a.Arena.Self.Reports) != 1 || a.Arena.Self.Entry.Tactic != 2 {
		t.Fatal("duplicate award or defence overwritten")
	}
	m.Arena.Attack = 2
	if out, _ := s.handle(request{Token: &a.Token, Move: &m}); out.(map[string]string)["error"] == "" {
		t.Fatal("altered retry accepted")
	}
	b = post(t, s, b.Token, "null")
	lost := b.Arena.Self.Reports[0]
	if !lost.Home || lost.Won || len(lost.Frames) < 2 || lost.Tactics != [2]int{0, 1} || len(b.Arena.Self.Claims) != 1 {
		t.Fatal("missing defence report")
	}
	a = send(a, order(a, "arenaFight", nil, b), false)
	b = publish(b, &strong)
	a = publish(a, &entry)
	b = send(b, order(b, "arenaReturn", nil, a), true)
	b = send(b, order(b, "arenaReturn", nil, a), false)
	a = post(t, s, a.Token, "null")
	if len(a.Arena.Self.Claims) != 0 || len(b.Arena.Self.Claims) != 0 || b.Arena.Self.Points != 25 || b.Arena.Remaining != 4 {
		t.Fatal("revenge chain or double charge")
	}
	a = publish(a, &strong)
	for i := 0; i < 5; i++ {
		dest := publish(register(), &entry)
		a = send(a, order(a, "arenaFight", nil, dest), i < 4)
		if i == 0 && !strings.Contains(a.Result.Text, "晋升白银") {
			t.Fatal(a.Result)
		}
	}
	if a.Arena.Self.Points != 125 || a.Arena.Rows[0].Tier != "黄金" || a.Arena.Remaining != 0 {
		t.Fatal("bad ladder")
	}
	yesterday := order(a, "arenaFight", nil, b)
	now = now.Add(24 * time.Hour)
	a = send(a, yesterday, false)
	if a.Arena.Remaining != 5 || a.Arena.Self.Points != 125 {
		t.Fatal("wrong midnight rollover")
	}
	// A loss consumes only the attacker's ticket. A defence victory pays once, even if retried.
	b = publish(b, &entry)
	attack := order(b, "arenaFight", nil, a)
	b = send(b, attack, true)
	b = send(b, attack, true)
	a = post(t, s, a.Token, "null")
	if a.Arena.Self.Points != 133 || a.Arena.Remaining != 5 || b.Arena.Remaining != 4 || !a.Arena.Self.Reports[0].Home || a.Arena.Self.Reports[0].Gain != 8 {
		t.Fatal("bad defence reward or ticket count")
	}
	now = now.Add(28 * 24 * time.Hour)
	s = open()
	b = post(t, s, b.Token, "null")
	s = open()
	a = post(t, s, a.Token, "null")
	if b.Mine.Champion != 0 || b.Atlas[0].Champion != 1 || a.Mine.Champion != 1 || a.Arena.Self != nil || len(a.Arena.Rows) != 0 || a.Arena.Season != 2 {
		t.Fatal("season winner not persisted")
	}
	a = publish(a, &entry)
	if a.Arena.Rows[0].Champion != 1 || a.Arena.Self.Points != 0 {
		t.Fatal("crown must survive a new entry, points must reset")
	}
	now = now.Add(28 * 24 * time.Hour)
	a = post(t, s, a.Token, "null")
	if a.Mine.Champion != 1 || a.Arena.Self != nil || a.Arena.Season != 3 {
		t.Fatal("a season without victories must not award a title")
	}
}

func TestArenaStatsAndDefence(t *testing.T) {
	k := ArenaEntry{Breed: "diamond", Talent: "brave", Mutation: "king", Gear: []int{3, 3, 3, 3}, Love: 100, Bosses: 10, Waves: 125}
	if got := k.stats(); got != (arenaStats{50, 25, 41, 39}) {
		t.Fatalf("bad stats %+v", got)
	}
	weak := ArenaEntry{Breed: "common", Gear: []int{0, 0, 0, 0}}
	won, frames := arenaFight(weak, k, func() int { return 25 })
	if won || frames[len(frames)-1][0] != 0 {
		t.Fatal("offline guard did not fight back")
	}
	won, frames = arenaFight(weak, weak, func() int { return 99 })
	if won || len(frames) != 41 {
		t.Fatal("stalemate failed to terminate")
	}
}
