package main

import "testing"

func TestLifeProgress(t *testing.T) {
	farm := newPlayer("1001", 20)
	p := Progress{Level: 8, NestLevel: 2, IncubatorLevel: 2, Discovered: []string{"common"}, BestLove: 80, Service: []int{50, 0, 0, 0, 0, 0, 0, 0}}
	if !p.valid() || !farm.merge(p) || farm.Progress.prosperity() != 36 {
		t.Fatal("first sync", farm.Progress)
	}
	p.BestLove = 0
	p.Service = nil
	if farm.merge(p) || farm.Progress.prosperity() != 36 {
		t.Fatal("old client reset progress")
	}
	p.Service = []int{1, 65, 0, 0, 0, 0, 0, 0}
	old := farm.Progress
	if !farm.merge(p) || farm.Progress.Service[0] != 50 || farm.Progress.Service[1] != 65 || old.Service[1] != 0 {
		t.Fatal("per-class merge modified old record")
	}
	p.Level = 7
	if p.valid() {
		t.Fatal("early captain")
	}
	p.Level = 30
	p.Service[2] = 66
	if p.valid() {
		t.Fatal("service over cap")
	}
	p.Service = []int{1, 2}
	if p.valid() {
		t.Fatal("truncated service")
	}
	p.Service = nil
	p.BestLove = 101
	if p.valid() {
		t.Fatal("love over cap")
	}
	p.BestLove = 100
	p.Nursery = 3
	p.Pasture = 3
	p.NestLevel = 7
	p.IncubatorLevel = 4
	if !p.valid() || p.prosperity() != 100 {
		t.Fatal("prosperity cap")
	}
}
