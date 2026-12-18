package main

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
)

func TestPreviewRanking(t *testing.T) {
	file := filepath.Join(t.TempDir(), "data.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	sync := func(token string, wave int) response {
		t.Helper()
		out, err := s.handle(request{Token: &token, Progress: &Progress{Level: 2, NestLevel: 1, BestWave: wave, Discovered: []string{"common"}}, Postcard: &Postcard{Scene: 3, Chapter: 1, Birds: 7, Guards: [][4]int{{1, -101, 25, 2}}}})
		if err != nil {
			t.Fatal(err)
		}
		return out.(response)
	}
	a := sync("", 8)
	b := sync("", 14)
	sync("", 14)
	s, err = openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	rows := sync(a.Token, 7).Ranking
	if len(rows) != 3 || rows[0].ID != b.Mine.ID || rows[2].Preview.Scene != 3 || rows[2].Best != 8 || rows[0].Preview.Guards[0][1] != -101 {
		t.Fatal(rows)
	}
	raw, _ := json.Marshal(rows)
	for _, k := range []string{a.Token, b.Token, "rice", "trap", "logs", "visited", "xp"} {
		if strings.Contains(string(raw), k) {
			t.Fatal("private field in ranking")
		}
	}
	legacy := &Postcard{Guards: [][4]int{}}
	upgraded := &Postcard{Scene: 4, Guards: [][4]int{}}
	if !legacy.valid() || !upgraded.valid() || sameCard(legacy, upgraded) {
		t.Fatal("scene change ignored")
	}
	for _, scene := range []int{-1, 5} {
		if out, _ := s.handle(request{Token: &a.Token, Postcard: &Postcard{Scene: scene, Guards: [][4]int{}}}); out.(map[string]string)["error"] == "" {
			t.Fatal("invalid scene accepted")
		}
	}
	if post(t, s, a.Token, "null").Ranking != nil {
		t.Fatal("legacy reply changed")
	}
	if out, _ := s.handle(request{Token: &a.Token, Postcard: &Postcard{Guards: [][4]int{{11, 0, 0, 1}}}}); out.(map[string]string)["error"] == "" {
		t.Fatal("invalid guard")
	}
}
