package main

import (
	"strings"
	"testing"
)

func TestSneakNoRoll(t *testing.T) {
	roll := func() int { t.Fatal("sneak used a second dice roll"); return 0 }
	for _, test := range []struct{ trail, outcome string }{
		{"!", "中途撤退"}, {strings.Repeat("q", 300), "潜入超时"},
		{"a", ""}, {strings.Repeat("q", 301), ""}, {"win", ""}, {strings.Repeat("q", 299) + "!", ""},
		{strings.Repeat("a", 300), ""}, // continued moving after the alarm
	} {
		player, owner := newPlayer("1001", 1), newPlayer("1002", 1)
		y := &owner.Farm
		y.Trap = true
		rev := y.Revision
		move := Move{Action: "sneak", Target: &y.ID, Revision: &rev, Seq: 1, Trail: test.trail}
		result := player.resolve(move, y, roll, 1)
		if test.outcome == "" {
			if result.OK || !y.Trap || y.Rice != 30 || player.Farm.Rice != 30 || player.Plays != 0 || len(y.Logs) != 0 || len(player.Farm.Visited) != 0 {
				t.Fatal("invalid trail modified a yard", result)
			}
			continue
		}
		if !result.OK || !strings.Contains(y.Logs[0], test.outcome) || y.Trap || y.Rice != 46 || player.Farm.Rice != 14 || player.Plays != 1 {
			t.Fatal("wrong settlement", result)
		}
	}
}

func TestVillageHelpAndFestival(t *testing.T) {
	a, b, c, d, e := newPlayer("1001", 9), newPlayer("1002", 9), newPlayer("1003", 9), newPlayer("1004", 9), newPlayer("1005", 9)
	farms := map[string]*Yard{}
	for _, p := range []*Player{a, b, c, d, e} {
		farms[p.Farm.ID] = &p.Farm
	}
	play := func(p, q *Player, action string) bool {
		y := &q.Farm
		rev := y.Revision
		m := Move{Action: action, Target: &y.ID, Revision: &rev, Seq: 1}
		return p.resolve(m, y, func() int { return 50 }, 0).OK
	}
	a.Plays = 8
	if play(a, a, "like") || play(a, a, "aid") || !play(a, b, "like") || play(a, b, "like") || !play(a, c, "like") || !play(a, d, "like") || play(a, e, "like") || b.Farm.Revision != 0 || a.Farm.Revision != 0 || b.Farm.Likes != 1 {
		t.Fatal("daily like limit or patrol version")
	}
	if play(a, b, "aid") {
		t.Fatal("no guards")
	}
	a.Postcard = &Postcard{Guards: [][4]int{{0, 0, 0, 2}, {7, 100, 0, 4}, {2, 200, 0, 4}}}
	c.Postcard = a.Postcard
	if !play(a, b, "aid") || play(a, c, "aid") || play(c, b, "aid") || a.Plays != 8 || b.Farm.Aid.Kind != 7 || b.Farm.Aid.Level != 4 || b.Farm.Revision != 1 {
		t.Fatal("wrong deployment")
	}
	a.Plays = 0
	if play(a, b, "steal") || !play(c, b, "steal") || b.Farm.Stops != 1 || play(c, b, "aid") {
		t.Fatal("aid protection")
	}
	payFestival(farms)
	if a.Farm.FestivalPaid || a.Farm.Harvest != 5 {
		t.Fatal("early payout")
	}
	if !play(c, a, "like") {
		t.Fatal("sixth point")
	}
	payFestival(farms)
	payFestival(farms)
	if a.Farm.Rice != 42 || c.Farm.Rice != 34 || b.Farm.Rice != 38 || b.Farm.FestivalPaid {
		t.Fatal("duplicate or ineligible grant")
	}
	if !play(b, d, "like") {
		t.Fatal("late participant")
	}
	payFestival(farms)
	if b.Farm.Rice != 50 || a.Farm.Rice != 42 {
		t.Fatal("late award")
	}
	b.refresh(10)
	if b.Farm.Aid != nil || !b.Farm.FestivalPaid || b.Farm.Stops != 1 || len(b.Farm.Visited) != 0 {
		t.Fatal("daily refresh")
	}
	b.refresh(11)
	if b.Farm.FestivalPaid || b.Farm.Harvest+b.Farm.Stops+b.Farm.Likes != 0 {
		t.Fatal("Monday refresh")
	}
}
