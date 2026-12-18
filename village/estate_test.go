package main

import "testing"

func TestEstateProgress(t *testing.T) {
	p := Progress{Level: 20, NestLevel: 7, Discovered: []string{"common"}}
	if !p.valid() {
		t.Fatal("legacy progress")
	}
	for _, row := range [][3]int{{6, 1, 0}, {10, 1, 1}, {14, 2, 1}, {18, 2, 2}, {22, 3, 2}, {26, 3, 3}} {
		p.Level, p.Nursery, p.Pasture = row[0], row[1], row[2]
		if !p.valid() {
			t.Fatalf("cannot unlock %+v", p)
		}
		p.Level--
		if p.valid() {
			t.Fatalf("premature unlock %+v", p)
		}
	}
	p.Level = 30
	user := Player{}
	if !p.valid() || !user.merge(p) {
		t.Fatal("max level")
	}
	p.Level = 20
	p.Nursery = 0
	p.Pasture = 0
	if user.merge(p) || user.Progress.Nursery != 3 || user.Progress.Pasture != 3 || user.Progress.Level != 30 {
		t.Fatal("old device downgraded estate")
	}
	p.Level = 30
	p.XP = 1
	if p.valid() {
		t.Fatal("accepted overflow XP")
	}
	p.XP = 0
	p.Pasture = 4
	if p.valid() {
		t.Fatal("accepted bad expansion")
	}
}
