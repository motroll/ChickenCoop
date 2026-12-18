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
