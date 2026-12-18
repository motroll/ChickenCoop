package main

import (
	"fmt"
	"path/filepath"
	"testing"
	"time"
)

func TestWeeklyTactics(t *testing.T) {
	for kind := 0; kind < 3; kind++ {
		day := (3000+kind)*7 - 3
		p := newPlayer("1001", day)
		p.Postcard = &Postcard{Guards: [][4]int{{0, 0, 0, 5}, {1, 100, 0, 5}, {2, 200, 0, 5}}}
		data := database{"test": p}
		attack := func(team int) {
			target := fmt.Sprint(team)
			before := p.weekly(data, day)
			if !p.strike(data, Move{Target: &target, Revision: &day}, day).OK || p.Raid.Damage-before.Damage != before.Hits[team] {
				t.Fatal("quote mismatch", kind)
			}
		}
		attack(kind)
		w := p.weekly(data, day)
		expected := [3][3]int{{40, 50, 0}, {25, 0, 50}, {50, 60, 60}}
		if w.Boosts != expected[kind] {
			t.Fatal(kind, w.Boosts)
		}
		attack(kind)
		if kind == 2 && p.weekly(data, day).Boosts[2] != 0 {
			t.Fatal("tiger chain must end")
		}
		p.refresh(day + 1)
		w = p.weekly(data, day+1)
		if w.Left != 3 || w.Boosts[kind] != 50 || w.Boosts[(kind+1)%3] != 0 || w.Boosts[(kind+2)%3] != 0 {
			t.Fatal("daily reset", w)
		}
	}
}
func TestPermanentRaidReceipts(t *testing.T) {
	file := filepath.Join(t.TempDir(), "receipts.json")
	now := time.Date(2026, 12, 14, 2, 0, 0, 0, time.UTC)
	start := func() *server {
		s, err := openServer(file)
		if err != nil {
			t.Fatal(err)
		}
		s.now = func() time.Time { return now }
		return s
	}
	s := start()
	r := post(t, s, "", "null")
	p := s.users[digest(r.Token)]
	p.Postcard = &Postcard{Guards: [][4]int{{0, 0, 0, 5}, {1, 100, 0, 5}, {2, 200, 0, 5}}}
	p.Raid = Raid{Week: r.Weekly.Week, Damage: 1199, Today: 3}
	r = post(t, s, r.Token, "null")
	if r.Weekly.Ore != 1 || r.Weekly.Cards != 0 {
		t.Fatal("old save did not receive first milestone")
	}
	now = now.Add(24 * time.Hour)
	r = post(t, s, r.Token, "null")
	req := fmt.Sprintf(`{"action":"raid","seq":1,"target":"0","revision":%d}`, r.Weekly.Day)
	r = post(t, s, r.Token, req)
	if !r.Result.OK || r.Weekly.Cards != 1 || r.Weekly.Ore != 1 {
		t.Fatal("gold card not granted")
	}
	s = start()
	now = now.Add(7 * 24 * time.Hour)
	r = post(t, s, r.Token, req)
	if !r.Result.OK || r.Weekly.Cards != 1 || r.Weekly.Ore != 1 || r.Weekly.Left != 3 || r.Weekly.Damage != 0 {
		t.Fatal("receipt across Monday", r.Weekly)
	}
}
func TestLegacyMerge(t *testing.T) {
	p := newPlayer("1001", 10)
	q := Progress{Level: 30, NestLevel: 1, BestWave: 30, Discovered: []string{"common"}, LegacyXP: 1800, Generation: 2, Path: 3}
	if !q.valid() || !p.merge(q) {
		t.Fatal("new generation")
	}
	q.Generation = 0
	q.Path = 0
	q.LegacyXP = 0
	if p.merge(q) || p.Progress.Path != 3 || p.Progress.LegacyXP != 1800 {
		t.Fatal("old device regression")
	}
	q.Generation = 2
	q.Path = 1
	q.LegacyXP = 1900
	if !p.merge(q) || p.Progress.Path != 3 || p.Progress.LegacyXP != 1900 {
		t.Fatal("same-generation conflict")
	}
	q.Generation = 3
	if q.valid() {
		t.Fatal("unearned generation")
	}
	q.LegacyXP = 2700
	if !q.valid() || !p.merge(q) || p.Progress.Path != 1 {
		t.Fatal("new route")
	}
	q.Level = 29
	if q.valid() {
		t.Fatal("early reputation")
	}
}
