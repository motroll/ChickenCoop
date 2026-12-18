package main

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"
)

// TestMongoRoundTrip needs a running mongod. It writes into its own throwaway
// database so it never touches the live village: COOP_TEST_MONGO=1 go test -run Mongo
func TestMongoRoundTrip(t *testing.T) {
	if os.Getenv("COOP_TEST_MONGO") != "1" {
		t.Skip("设置 COOP_TEST_MONGO=1 才跑 Mongo 用例")
	}
	uri := env("COOP_MONGO_URI", "mongodb://127.0.0.1:27017")
	name := fmt.Sprintf("chickencoop_test_%d", time.Now().UnixNano())
	st, err := openMongo(uri, name, 6*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := st.coll.Drop(nil); err != nil {
			t.Log(err)
		}
		_ = st.close()
	}()
	// 覆盖指针字段、空切片、空字符串与收据，确认 JSON→BSON→JSON 无损。
	raw := `{"raidOre":3,"raidCards":1,"raid":{"lastTeam":2,"broken":true,"paid":1,"week":12,"damage":40,"today":1,"bonus":false},` +
		`"postcard":{"title":"晒蛋","note":"今天下了 4 个"},"progress":{"wave":18,"gold":420},` +
		`"farm":{"id":"1001","name":"鸡舍 1001","hens":5,"trap":true,"losses":1,"revision":3,"rice":50,"day":20805,"tracks":["1002"],"visited":["1002"],"logs":["逮贼卡已布置"]},` +
		`"seq":7,"last":{"stamp":"7:take::0","result":{"ok":true,"text":"接回1只鸡"}},"plays":2}`
	src := &Player{}
	if err := json.Unmarshal([]byte(raw), src); err != nil {
		t.Fatal(err)
	}
	key := digest(strings.Repeat("a", 64))
	if err = st.save(database{key: src}); err != nil {
		t.Fatal(err)
	}
	got, err := st.load()
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[key] == nil {
		t.Fatalf("载入数量不对: %d", len(got))
	}
	want, _ := json.Marshal(src)
	have, _ := json.Marshal(got[key])
	if string(want) != string(have) {
		t.Fatalf("往返丢失数据\nwant %s\nhave %s", want, have)
	}
	if err = st.save(database{}); err != nil {
		t.Fatal(err)
	}
	if rest, err := st.load(); err != nil || len(rest) != 0 {
		t.Fatalf("清空失败: %v %d", err, len(rest))
	}
}

// TestMongoSeedsFile 确认空集合会从旧 JSON 导入，且非空集合不会重复导入。
func TestMongoSeedsFile(t *testing.T) {
	if os.Getenv("COOP_TEST_MONGO") != "1" {
		t.Skip("设置 COOP_TEST_MONGO=1 才跑 Mongo 用例")
	}
	uri := env("COOP_MONGO_URI", "mongodb://127.0.0.1:27017")
	name := fmt.Sprintf("chickencoop_seed_%d", time.Now().UnixNano())
	dir := t.TempDir()
	file := dir + "/v.json"
	token := strings.Repeat("b", 64)
	old := `{"` + digest(token) + `":{"farm":{"id":"1001","name":"鸡舍 1001","hens":4,"rice":30,"trap":false,"day":25000,"losses":0,"visited":[],"logs":[],"revision":0},"seq":0,"last":null,"plays":0}}`
	if err := os.WriteFile(file, []byte(old), 0600); err != nil {
		t.Fatal(err)
	}
	s, err := openMongoServer(uri, name, file, 6*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	if len(s.users) != 1 {
		t.Fatalf("导入数量不对: %d", len(s.users))
	}
	if err = s.store.close(); err != nil {
		t.Fatal(err)
	}
	// 第二次启动集合已非空，改动 JSON 也不应覆盖 Mongo。
	other := `{"` + digest(strings.Repeat("c", 64)) + `":{"farm":{"id":"1002","name":"鸡舍 1002","hens":4,"rice":30,"trap":false,"day":25000,"losses":0,"visited":[],"logs":[],"revision":0},"seq":0,"last":null,"plays":0}}`
	if err := os.WriteFile(file, []byte(other), 0600); err != nil {
		t.Fatal(err)
	}
	s2, err := openMongoServer(uri, name, file, 6*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		_ = s2.store.(*mongoStore).coll.Drop(nil)
		_ = s2.store.close()
	}()
	if len(s2.users) != 1 || s2.users[digest(token)] == nil {
		t.Fatalf("第二次启动重放过 JSON: %d", len(s2.users))
	}
}
