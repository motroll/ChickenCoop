package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

func post(t *testing.T, s *server, token, move string) response {
	t.Helper()
	w := httptest.NewRecorder()
	r := httptest.NewRequest("POST", "/village", strings.NewReader(fmt.Sprintf(`{"token":%q,"page":0,"move":%s}`, token, move)))
	s.ServeHTTP(w, r)
	var reply response
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &reply) != nil || reply.Token == "" || reply.Neighbors == nil {
		t.Fatalf("unexpected response: %d %s", w.Code, w.Body.String())
	}
	return reply
}
func TestTransferRecovery(t *testing.T) {
	file := filepath.Join(t.TempDir(), "db.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.roll = func() int { return 25 }
	now := time.Now()
	s.now = func() time.Time { return now }
	a := post(t, s, "", "null")
	b := post(t, s, "", "null")
	trap := post(t, s, b.Token, `{"action":"trap","target":"","revision":0,"seq":1}`)
	if !trap.Mine.Trap {
		t.Fatal("missing trap")
	}
	steal := `{"action":"steal","target":"1002","revision":1,"seq":1}`
	var wg sync.WaitGroup
	for i := 0; i < 6; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			got := post(t, s, a.Token, steal)
			if !got.Result.OK || got.Mine.Rice != 14 {
				t.Error("retry duplicated loss")
			}
		}()
	}
	wg.Wait()
	s, err = openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return now }
	s.roll = func() int { return 0 }
	if post(t, s, a.Token, steal).Mine.Rice != 14 {
		t.Fatal("lost receipt")
	}
	other := post(t, s, b.Token, "null")
	if other.Mine.Rice != 46 || other.Mine.Trap {
		t.Fatal("target transfer")
	}
	now = now.Add(24 * time.Hour)
	rev := post(t, s, b.Token, "null").Mine.Revision
	got := post(t, s, a.Token, fmt.Sprintf(`{"action":"steal","target":"1002","revision":%d,"seq":2}`, rev))
	if got.Mine.Hens != 5 || got.Neighbors[0].Hens != 3 || got.Neighbors[0].Losses != 1 {
		t.Fatal("daily reset or transfer")
	}
	if post(t, s, a.Token, `{"action":"gift","target":"1002","revision":0,"seq":3}`).Result.OK {
		t.Fatal("accepted stale revision")
	}
	take := `{"action":"take","target":"","revision":0,"seq":4}`
	s.file = filepath.Join(file, "invalid")
	if _, err = s.handle(request{Token: &a.Token, Move: &Move{Action: "take", Seq: 4, Target: new(string), Revision: new(int)}}); err == nil {
		t.Fatal("write should fail")
	}
	s.file = file
	if post(t, s, a.Token, take).Mine.Hens != 4 {
		t.Fatal("failed write leaked")
	}
}
func TestLegacyAndLimits(t *testing.T) {
	file := filepath.Join(t.TempDir(), "db.json")
	token := strings.Repeat("a", 64)
	old := `{"` + digest(token) + `":{"farm":{"id":"1001","name":"鸡舍 1001","hens":1,"rice":30,"trap":false,"day":25000,"losses":0,"visited":[],"logs":[],"revision":0},"seq":1,"last":{"stamp":"1:take::0","result":{"ok":true,"text":"接回"}},"plays":8}}`
	if err := os.WriteFile(file, []byte(old), 0600); err != nil {
		t.Fatal(err)
	}
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	s.now = func() time.Time { return time.Unix(21000*86400, 0) }
	if got := post(t, s, token, `{"action":"take","target":"","revision":0,"seq":1}`); !got.Result.OK || got.Mine.Hens != 1 {
		t.Fatal("old receipt")
	}
	for _, m := range []string{`{"action":"take","target":"","revision":0,"seq":2}`, `{"action":"trap","target":"","revision":0,"seq":3}`} {
		if post(t, s, token, m).Result.OK {
			t.Fatal("limit bypass")
		}
	}
	for _, tc := range []struct {
		method, raw string
		code        int
	}{{http.MethodOptions, "", 204}, {"POST", "{", 400}, {"POST", strings.Repeat("x", 2050), 413}} {
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest(tc.method, "/village", strings.NewReader(tc.raw)))
		if w.Code != tc.code {
			t.Error(w.Code)
		}
	}
}
func TestProgress(t *testing.T) {
	file := filepath.Join(t.TempDir(), "data.json")
	s, err := openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	token := ""
	syncFarm := func(p Progress) response {
		t.Helper()
		v, err := s.handle(request{Token: &token, Progress: &p})
		if err != nil {
			t.Fatal(err)
		}
		return v.(response)
	}
	a := syncFarm(Progress{Level: 7, XP: 13, NestLevel: 4, IncubatorLevel: 3, Hatched: 16, BestWave: 14, Discovered: []string{"common", "gold"}})
	token = a.Token
	s, err = openServer(file)
	if err != nil {
		t.Fatal(err)
	}
	next := syncFarm(Progress{Level: 3, XP: 55, NestLevel: 2, Hatched: 4, BestWave: 16, Discovered: []string{"common", "rainbow"}})
	p := next.Progress
	if p.Level != 7 || p.XP != 13 || p.NestLevel != 4 || p.IncubatorLevel != 3 || p.Hatched != 16 || p.BestWave != 16 || len(p.Discovered) != 3 {
		t.Fatalf("bad merge: %+v", p)
	}
	upgrade := *p
	upgrade.IncubatorLevel = 4
	if syncFarm(upgrade).Progress.IncubatorLevel != 4 || syncFarm(*p).Progress.IncubatorLevel != 4 {
		t.Fatal("incubator upgrade lost on stale sync")
	}
	for _, level := range []int{-1, 5} {
		upgrade.IncubatorLevel = level
		if upgrade.valid() {
			t.Fatal("bad incubator level accepted")
		}
	}
	if other := post(t, s, "", "null"); other.Progress != nil {
		t.Fatal("progress visible to another farm")
	}
	v, _ := s.handle(request{Token: &token, Progress: &Progress{Level: 31, NestLevel: 1, Discovered: []string{"common"}}})
	if _, ok := v.(response); ok {
		t.Fatal("bad level accepted")
	}
	v, _ = s.handle(request{Token: &token, Progress: &Progress{Level: 7, NestLevel: 1, BestWave: 3, Bosses: 4, Hatched: 0, Discovered: []string{"common"}}})
	if _, ok := v.(response); ok {
		t.Fatal("boss count beyond best wave accepted")
	}
}
