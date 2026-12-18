package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math/big"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"sort"
	"strconv"
	"sync"
	"time"
)

type database map[string]*Player
type server struct {
	mu    sync.Mutex
	file  string
	store store
	users database
	now   func() time.Time
	roll  func() int
}
type request struct {
	Postcard *Postcard `json:"postcard,omitempty"`
	Progress *Progress `json:"progress,omitempty"`
	Token    *string   `json:"token"`
	Move     *Move     `json:"move"`
	Page     int       `json:"page"`
}
type response struct {
	Account       FarmLedger `json:"account"`
	Tier          int        `json:"tier"`
	Arena         ArenaBoard `json:"arena"`
	SocialVersion int        `json:"socialVersion"`
	ServerTime    int64      `json:"serverTime"`
	SneakVersion  int        `json:"sneakVersion"`
	Atlas         []Neighbor `json:"atlas"`
	Pursuit       []Neighbor `json:"pursuit"`
	Weekly        Weekly     `json:"weekly"`
	Ranking       []Standing `json:"ranking,omitempty"`
	Progress      *Progress  `json:"progress,omitempty"`
	Token         string     `json:"token"`
	Seq           int        `json:"seq"`
	Mine          Yard       `json:"mine"`
	Neighbors     []Neighbor `json:"neighbors"`
	Page          int        `json:"page"`
	Pages         int        `json:"pages"`
	Result        *Result    `json:"result"`
}

func digest(s string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(s))) }
func newServer() *server {
	return &server{users: database{}, now: time.Now, roll: func() int {
		num, err := rand.Int(rand.Reader, big.NewInt(100))
		if err != nil {
			panic(err)
		}
		return int(num.Int64())
	}}
}
func loadFile(file string) (database, error) {
	raw, err := os.ReadFile(file)
	if errors.Is(err, os.ErrNotExist) {
		return database{}, nil
	}
	if err != nil {
		return nil, err
	}
	users := database{}
	if err = json.Unmarshal(raw, &users); err != nil {
		return nil, err
	}
	if users == nil {
		return nil, errors.New("empty village database")
	}
	return users, nil
}
func validate(users database) error {
	ids := map[string]bool{}
	for k, p := range users {
		if p != nil {
			if !p.Account.valid() {
				return errors.New("invalid farm ledger")
			}
			if p.Ledger.Training < 0 || p.Ledger.Training > maxTraining || p.Ledger.LastDay < 0 {
				return errors.New("invalid arena ledger")
			}
			if p.Arena != nil && p.Arena.Pick != nil {
				e, ok := p.verifiedEntry()
				if !ok || !reflect.DeepEqual(e, p.Arena.Entry) {
					return errors.New("arena lineup does not match ledger")
				}
			}
		}
		if len(k) != 64 || p == nil || p.Farm.ID == "" || ids[p.Farm.ID] || p.Farm.Hens < 1 {
			return errors.New("invalid village record")
		}
		ids[p.Farm.ID] = true
	}
	return nil
}
func openServer(file string) (*server, error) {
	s := newServer()
	s.file = file
	users, err := loadFile(file)
	if err != nil {
		return nil, err
	}
	if err = validate(users); err != nil {
		return nil, err
	}
	s.users = users
	return s, nil
}

// commit publishes a new world only after its receipt is durable.
func (s *server) commit(users database) error {
	if s.store != nil {
		return s.store.save(users)
	}
	return persist(s.file, users)
}
func persist(path string, users database) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".village-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	err = json.NewEncoder(f).Encode(users)
	if err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}

// Serialize transfers and publish the new state only after its receipt is durable.
func (s *server) handle(req request) (any, error) {
	fail := func(text string) (any, error) { return map[string]string{"error": text}, nil }
	if req.Token == nil {
		return fail("身份无效")
	}
	token := *req.Token
	if token != "" {
		if _, err := hex.DecodeString(token); len(token) != 64 || err != nil {
			return fail("身份无效")
		}
	}
	// Older clients attach snapshots to every action. Do not let an action or
	// a retry also write the player's offline backup or public preview.
	if req.Move != nil {
		if farmMove(req.Move.Action) && (req.Progress != nil || req.Postcard != nil) {
			return fail("农场指令不能附带存档")
		}
		if req.Move.Arena != nil && (req.Progress != nil || req.Postcard != nil) {
			return fail("请刷新真人名册后重新选择阵容")
		}
		req.Progress, req.Postcard = nil, nil
	}
	if req.Postcard != nil && !req.Postcard.valid() {
		return fail("农场预览格式错误")
	}
	if req.Progress != nil && !req.Progress.valid() {
		return fail("农场进度格式错误")
	}
	if req.Move != nil && !req.Move.valid() {
		return fail("操作格式错误")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now := s.now().Unix()
	day := int((now + 8*3600) / 86400)
	data := database{}
	farms := map[string]*Yard{}
	dirty := false
	for k, p := range s.users {
		tmp := *p
		if p.Arena != nil && p.Arena.Pick == nil {
			// v1 lineups were client-authored. Preserve for audit only, never rank or reward them.
			tmp.Retired, tmp.Arena = p.Arena, nil
			tmp.Farm.note("真人赛名册已更新，请重新发布参赛阵容")
			dirty = true
		} else if p.Arena != nil {
			a := *p.Arena
			tmp.Arena = &a
		}
		tmp.Farm.Tracks = append([]string(nil), p.Farm.Tracks...)
		tmp.Farm.Visited = append([]string{}, p.Farm.Visited...)
		// Upgrade stored layouts too. A changed route invalidates outstanding attempts.
		if plan := p.Postcard.watchPlan(); tmp.Farm.Watch != plan {
			tmp.Farm.Watch = plan
			tmp.Farm.Revision++
			dirty = true
		}
		if tmp.grantRaidPrizes() != "" {
			dirty = true
		}
		if tmp.Farm.Day < day {
			tmp.refresh(day)
			dirty = true
		}
		data[k] = &tmp
		farms[tmp.Farm.ID] = &tmp.Farm
	}
	if closeArenaSeason(data, seasonNumber(day)) {
		dirty = true
	}
	if token == "" {
		if req.Move != nil || len(data) >= 200 {
			return fail("本村暂时无法加入")
		}
		var secret [32]byte
		if _, err := rand.Read(secret[:]); err != nil {
			return nil, err
		}
		token = hex.EncodeToString(secret[:])
		n := 1001 + len(data)
		for farms[strconv.Itoa(n)] != nil {
			n++
		}
		p := newPlayer(strconv.Itoa(n), day)
		data[digest(token)] = p
		farms[p.Farm.ID] = &p.Farm
		dirty = true
	}
	user := data[digest(token)]
	if user == nil {
		return fail("未找到原鸡栏，请连接原来的村庄")
	}
	before := user.Account
	user.Account.sync(now, day)
	if user.Account != before {
		dirty = true
	}
	if req.Postcard != nil {
		// Retain cosmetics only. Even pre-upgrade clients cannot import wealth.
		card := *req.Postcard
		card.Season, card.Points, card.Rare, card.Birds, card.Flock = 0, 0, 0, 0, nil
		req.Postcard = &card
	}
	if req.Move == nil && user.Ledger.attend(day) {
		dirty = true
	}
	if req.Progress != nil && user.merge(*req.Progress) {
		dirty = true
	}
	if req.Postcard != nil && !sameCard(user.Postcard, req.Postcard) {
		if plan := req.Postcard.watchPlan(); user.Farm.Watch != plan {
			user.Farm.Watch = plan
			user.Farm.Revision++
		}
		user.Postcard = req.Postcard
		dirty = true
	}
	var result *Result
	if m := req.Move; m != nil {
		stamp := fmt.Sprintf("%d:%s:%s:%d", m.Seq, m.Action, *m.Target, *m.Revision)
		if m.Arena != nil {
			payload, err := json.Marshal(m.Arena)
			if err != nil {
				return nil, err
			}
			stamp += ":" + digest(string(payload))
		}
		if m.Hot {
			stamp += ":hot"
		}
		if m.Action == "sneak" {
			stamp += ":" + digest(m.Trail)
		}
		if user.Last == nil || user.Last.Stamp != stamp {
			if m.Seq != user.Seq+1 {
				return fail("鸡栏已更新，请刷新后重试")
			}
			var outcome Result
			if farmMove(m.Action) {
				outcome = user.order(*m, day, s.roll)
			} else if m.Arena != nil {
				outcome = user.compete(data, *m, day, now, s.roll)
				if outcome.OK && m.Action != "arenaPost" && day == user.Account.Day {
					user.Account.award(farmDuel)
				}
			} else if m.Action == "raid" {
				outcome = user.strike(data, *m, day)
				if outcome.OK && day == user.Account.Day {
					user.Account.award(farmRaid)
				}
			} else {
				target := farms[*m.Target]
				stopped := 0
				if target != nil {
					stopped = target.Stops
				}
				outcome = user.resolve(*m, target, s.roll, now)
				if outcome.OK && target != nil && target.Stops > stopped && target.Aid != nil {
					if helper := farms[target.Aid.From]; helper != nil {
						helper.note("驻防捷报 · " + target.Name + " 守住了 " + user.Farm.Name + " 的潜入")
					}
				}
			}
			user.Last = &Receipt{stamp, outcome}
			user.Seq = m.Seq
			dirty = true
		}
		result = &user.Last.Result
	}
	if !user.Account.valid() {
		return nil, errors.New("unbalanced farm transaction")
	}
	if dirty {
		payFestival(farms)
		if err := s.commit(data); err != nil {
			return nil, err
		}
		s.users = data
	}
	others := []Neighbor{}
	for id, y := range farms {
		if id != user.Farm.ID {
			others = append(others, y.Neighbor)
		}
	}
	sort.Slice(others, func(i, j int) bool { return others[i].ID < others[j].ID })
	pages := max(1, (len(others)+2)/3)
	page := max(0, req.Page) % pages
	reply := response{Account: user.Account, Tier: farmTier(user.Account.Points), SocialVersion: 1, ServerTime: now, SneakVersion: 3, Atlas: others, Progress: user.Progress, Token: token, Seq: user.Seq, Mine: user.Farm, Neighbors: others[page*3 : min(len(others), page*3+3)], Page: page, Pages: pages, Result: result}
	if req.Postcard != nil || req.Move != nil && user.Postcard != nil {
		reply.Ranking = standings(data, day)
	}
	reply.Arena = arenaBoard(data, user, day)
	reply.Weekly = user.weekly(data, day)
	reply.Pursuit = []Neighbor{}
	for _, id := range user.Farm.Tracks {
		if y := farms[id]; y != nil {
			reply.Pursuit = append(reply.Pursuit, y.Neighbor)
		}
	}
	return reply, nil
}
func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if r.Method == "GET" && r.URL.Path == "/healthz" {
		io.WriteString(w, `{"ok":true}`)
		return
	}
	if r.URL.Path != "/village" {
		http.NotFound(w, r)
		return
	}
	if r.Method == "OPTIONS" {
		w.WriteHeader(204)
		return
	}
	if r.Method != "POST" {
		w.WriteHeader(405)
		return
	}
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 2048))
	if err != nil {
		w.WriteHeader(413)
		return
	}
	var req request
	if json.Unmarshal(raw, &req) != nil {
		w.WriteHeader(400)
		io.WriteString(w, `{"error":"请求格式错误"}`)
		return
	}
	if req.Move != nil && farmMove(req.Move.Action) && !strictArenaJSON(raw) {
		json.NewEncoder(w).Encode(map[string]string{"error": "农场指令格式错误"})
		return
	}
	if req.Move != nil && req.Move.Arena != nil {
		// Other village endpoints still tolerate legacy fields. Arena orders
		// must never contain offline snapshots, claimed stats or actor overrides.
		if !strictArenaJSON(raw) {
			json.NewEncoder(w).Encode(map[string]string{"error": "请刷新真人名册后重新选择阵容"})
			return
		}
	}
	reply, err := s.handle(req)
	if err != nil {
		log.Print(err)
		w.WriteHeader(500)
		reply = map[string]string{"error": "鸡栏暂时无法结算，请重试"}
	}
	json.NewEncoder(w).Encode(reply)
}
func env(k, fallback string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return fallback
}

// openStore picks the durable home of the village. MongoDB is the default; set
// COOP_STORE=file to keep the old single-JSON layout (tests and quick previews).
func openStore() (*server, error) {
	seed := env("COOP_DATA", "village-data.json")
	if env("COOP_STORE", "") == "file" {
		return openServer(seed)
	}
	uri := env("COOP_MONGO_URI", "mongodb://127.0.0.1:27017")
	name := env("COOP_MONGO_DB", "chickencoop")
	timeout := 6 * time.Second
	if v := env("COOP_MONGO_TIMEOUT", ""); v != "" {
		if secs, err := strconv.Atoi(v); err == nil && secs > 0 {
			timeout = time.Duration(secs) * time.Second
		}
	}
	s, err := openMongoServer(uri, name, seed, timeout)
	if err != nil {
		return nil, fmt.Errorf("连不上 MongoDB（%s/%s）：%w；临时退回文件存档请设 COOP_STORE=file", uri, name, err)
	}
	return s, nil
}
func main() {
	s, err := openStore()
	if err != nil {
		log.Fatal(err)
	}
	if s.store != nil {
		defer s.store.close()
	}
	addr := net.JoinHostPort(env("COOP_HOST", "127.0.0.1"), env("COOP_PORT", "8787"))
	srv := &http.Server{Addr: addr, Handler: s, ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 8 * time.Second, WriteTimeout: 10 * time.Second, IdleTimeout: 60 * time.Second}
	backend := "文件 " + env("COOP_DATA", "village-data.json")
	if s.store != nil {
		backend = fmt.Sprintf("MongoDB %s / %s.players（%d 名玩家）", env("COOP_MONGO_URI", "mongodb://127.0.0.1:27017"), env("COOP_MONGO_DB", "chickencoop"), len(s.users))
	}
	log.Printf("鸡舍邻里服务：http://%s/village｜存档：%s", addr, backend)
	log.Fatal(srv.ListenAndServe())
}
