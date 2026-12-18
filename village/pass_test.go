package main

import (
	"path/filepath"
	"testing"
	"time"
)

func TestSeasonBoundary(t *testing.T) {
	file := filepath.Join(t.TempDir(), "season.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2027, 1, 12, 15, 59, 59, 0, time.UTC)
	s.now = func() time.Time { return now }
	first := &Postcard{Guards: [][4]int{}, Season: 1, Points: 1580, Skin: 1}
	second := &Postcard{Guards: [][4]int{}, Season: 2, Points: 35, Skin: 2}
	sync := func(token string, c *Postcard) response {
		t.Helper()
		out, err := s.handle(request{Token: &token, Postcard: c, Progress: &Progress{Level: 1, NestLevel: 1, Discovered: []string{"common"}}})
		if err != nil {
			t.Fatal(err)
		}
		return out.(response)
	}
	old := sync("", first)
	b := sync("", second)
	if b.Ranking[0].Score != 1580 || b.Ranking[1].Score != 0 {
		t.Fatal("future points counted")
	}
	now = now.Add(time.Second)
	r := sync(b.Token, second)
	if r.Ranking[0].Score != 0 || r.Ranking[0].Preview.Skin != 1 || r.Ranking[1].Score != 35 {
		t.Fatal("Beijing reset did not preserve old cosmetics")
	}
	next := *second
	next.Points = 185
	next.Skin = 1
	if sync(old.Token, &next).Ranking[0].Score != 185 {
		t.Fatal("postcard did not update")
	}
	for _, bad := range []Postcard{{Skin: 4}, {Season: -1}, {Points: 1581}, {Points: -1}} {
		bad.Guards = [][4]int{}
		if bad.valid() {
			t.Fatal("invalid seasonal data accepted")
		}
	}
}
