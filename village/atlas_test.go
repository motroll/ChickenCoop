package main

import (
	"fmt"
	"path/filepath"
	"testing"
)

func TestVillageAtlas(t *testing.T) {
	file := filepath.Join(t.TempDir(), "atlas.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.roll = func() int { return 0 }
	first := post(t, s, "", "null")
	var last response
	for i := 0; i < 7; i++ {
		last = post(t, s, "", "null")
	}
	publish := func(d []int) any {
		out, err := s.handle(request{Token: &last.Token, Progress: &Progress{Level: 2, NestLevel: 1, Discovered: []string{"common"}}, Postcard: &Postcard{Decor: d, Guards: [][4]int{}}})
		if err != nil {
			t.Fatal(err)
		}
		return out
	}
	decor := make([]int, 27)
	decor[0] = 1
	decor[1] = 6
	decor[2] = 9
	publish(decor)
	updated := append([]int{}, decor...)
	updated[1] = 18
	publish(updated)
	for _, bad := range [][]int{{}, {1}, make([]int, 28), append([]int{61}, decor[1:]...), append([]int{6}, decor[1:]...)} {
		if _, ok := publish(bad).(response); ok {
			t.Fatalf("invalid decoration accepted: %v", bad)
		}
	}
	s, err = openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.roll = func() int { return 0 }
	m := post(t, s, first.Token, "null")
	if len(m.Neighbors) != 3 || len(m.Atlas) != 7 || m.Atlas[6].ID != last.Mine.ID {
		t.Fatal("atlas excluded distant farms")
	}
	if d := s.users[digest(last.Token)].Postcard.Decor; len(d) != 27 || d[1] != 18 {
		t.Fatal("lost changed layout")
	}
	target := m.Atlas[6]
	attempt := func(seq, rev int) response {
		return post(t, s, first.Token, fmt.Sprintf(`{"action":"steal","target":%q,"revision":%d,"seq":%d}`, target.ID, rev, seq))
	}
	post(t, s, last.Token, `{"action":"trap","target":"","revision":0,"seq":1}`)
	stale := attempt(1, target.Revision)
	if stale.Result.OK || !stale.Atlas[6].Trap {
		t.Fatal("stale target accepted")
	}
	for i := 0; i < 2; i++ {
		r := attempt(2, stale.Atlas[6].Revision)
		if !r.Result.OK || r.Mine.Hens != 4 || r.Atlas[6].Hens != 2 || r.Atlas[6].Trap {
			t.Fatal("cross-map settlement or replay")
		}
	}
	if attempt(3, stale.Atlas[6].Revision+1).Result.OK {
		t.Fatal("repeat theft")
	}
}
