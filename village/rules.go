package main

import (
	"fmt"
	"slices"
)

// Keep the wire format compatible with assets/scripts/Village.ts and village-data.json.
type Watchmate struct {
	From  string `json:"from"`
	Kind  int    `json:"kind"`
	Level int    `json:"level"`
}
type Neighbor struct {
	Champion int        `json:"champion,omitempty"`
	Aid      *Watchmate `json:"aid,omitempty"`
	Likes    int        `json:"likes,omitempty"`
	Stops    int        `json:"stops,omitempty"`
	Heists   int        `json:"heists,omitempty"`
	Harvest  int        `json:"harvest,omitempty"`
	Watch    int        `json:"watch,omitempty"`
	ID       string     `json:"id"`
	Name     string     `json:"name"`
	Hens     int        `json:"hens"`
	Trap     bool       `json:"trap"`
	Losses   int        `json:"losses"`
	Revision int        `json:"revision"`
}

// Evidence is private to the owner. Preserve the patrol inputs from before the theft.
type Incident struct {
	Aid      *Watchmate `json:"aid,omitempty"`
	Thief    string     `json:"thief"`
	At       int64      `json:"at"`
	Revision int        `json:"revision"`
	Trap     bool       `json:"trap"`
	Watch    int        `json:"watch"`
	Trail    string     `json:"trail,omitempty"`
}

func (y *Yard) fresh(id string, now int64) bool {
	for _, event := range y.Incidents {
		if event.Thief == id && now >= event.At && now-event.At < 1800 {
			return true
		}
	}
	return false
}

type Yard struct {
	FestivalPaid bool       `json:"festivalPaid,omitempty"`
	Incidents    []Incident `json:"incidents,omitempty"`
	Tracks       []string   `json:"tracks,omitempty"`
	Neighbor
	Rice    int      `json:"rice"`
	Day     int      `json:"day"`
	Visited []string `json:"visited"`
	Logs    []string `json:"logs"`
}
type Move struct {
	Arena    *ArenaOrder `json:"arena,omitempty"`
	Hot      bool        `json:"hot,omitempty"`
	Trail    string      `json:"trail,omitempty"`
	Action   string      `json:"action"`
	Target   *string     `json:"target"`
	Revision *int        `json:"revision"`
	Seq      int         `json:"seq"`
}
type Result struct {
	OK   bool   `json:"ok"`
	Text string `json:"text"`
}
type Receipt struct {
	Stamp  string `json:"stamp"`
	Result Result `json:"result"`
}
type Player struct {
	Account FarmLedger  `json:"account"`
	Ledger  ArenaLedger `json:"arenaLedger"`
	Retired *ArenaState `json:"retiredArena,omitempty"`
	Arena   *ArenaState `json:"arena,omitempty"`
	// Lifetime grants survive the weekly reset and lost client responses.
	RaidOre   int       `json:"raidOre"`
	RaidCards int       `json:"raidCards"`
	Raid      Raid      `json:"raid"`
	Postcard  *Postcard `json:"postcard,omitempty"`
	Progress  *Progress `json:"progress,omitempty"`
	Farm      Yard      `json:"farm"`
	Seq       int       `json:"seq"`
	Last      *Receipt  `json:"last"`
	Plays     int       `json:"plays"`
}

func newPlayer(id string, day int) *Player {
	return &Player{Farm: Yard{Neighbor: Neighbor{ID: id, Name: "鸡舍 " + id, Hens: 3}, Rice: 30, Day: day, Visited: []string{}, Logs: []string{}}}
}
func (p *Player) refresh(day int) {
	y := &p.Farm
	if day <= y.Day {
		return
	}
	p.Plays = 0
	if p.Arena != nil {
		p.Arena.Fought = nil
		p.Arena.Returned = nil
	}
	if (y.Day+3)/7 != (day+3)/7 {
		y.FestivalPaid = false
		y.Likes, y.Stops, y.Heists, y.Harvest = 0, 0, 0, 0
	}
	y.Aid = nil
	y.Day = day
	y.Losses = 0
	y.Tracks = nil
	y.Incidents = nil
	p.Raid.Today = 0
	p.Raid.LastTeam = 0
	p.Raid.Broken = false
	y.Visited = []string{}
	y.Rice += 10
	if y.Hens < 5 {
		y.Hens++
	}
	y.Revision++
}

// The receipt and all participant grants commit together, including late joiners.
func payFestival(farms map[string]*Yard) {
	total := 0
	for _, y := range farms {
		total += y.Harvest
	}
	if total < 6 {
		return
	}
	for _, y := range farms {
		if y.Harvest > 0 && !y.FestivalPaid {
			y.FestivalPaid = true
			y.Rice += 12
			y.note("丰收节达成 · 本周参与奖励 +12 米")
		}
	}
}
func (y *Yard) note(text string) {
	y.Logs = append([]string{text}, y.Logs...)
	y.Logs = y.Logs[:min(8, len(y.Logs))]
}
func (y *Yard) record(text string) {
	y.note(text)
	y.Revision++
}
func (m Move) valid() bool {
	if m.Hot && m.Action != "revenge" {
		return false
	}
	if m.Target == nil || m.Revision == nil || *m.Revision < 0 || m.Seq < 1 || len(*m.Target) > 12 {
		return false
	}
	if m.Action == "arenaPost" || m.Action == "arenaFight" || m.Action == "arenaReturn" {
		return m.Arena != nil && m.Trail == ""
	}
	if m.Arena != nil {
		return false
	}
	if m.Action == "sneak" {
		return len(m.Trail) > 0 && len(m.Trail) <= 300
	}
	if m.Trail != "" {
		return false
	}
	if farmMove(m.Action) {
		return *m.Target != ""
	}
	switch m.Action {
	case "raid":
		return *m.Target == "0" || *m.Target == "1" || *m.Target == "2"
	case "like", "aid", "gift", "steal", "take", "trap", "revenge":
		return true
	}
	return false
}
func reject(text string) Result { return Result{Text: text} }
func (p *Player) resolve(m Move, other *Yard, roll func() int, now int64) Result {
	me := &p.Farm
	card := m.Action == "gift" || m.Action == "steal" || m.Action == "sneak" || m.Action == "trap"
	if card && p.Plays >= 8 {
		return reject("每天最多使用 8 张真人互动卡")
	}
	var text string
	switch m.Action {
	case "trap":
		if me.Trap {
			return reject("逮贼卡已布置，等下一位来客")
		}
		me.Trap = true
		text = "逮贼卡已布置，下次有人偷鸡时生效"
	case "take":
		if me.Hens < 2 {
			return reject("鸡栏至少保留一只鸡")
		}
		me.Hens--
		text = "接回一只田园鸡，已加入主农场"
	case "like", "aid", "gift", "steal", "sneak", "revenge":
		if other == nil || other.ID == me.ID {
			return reject("请选择其他鸡舍")
		}
		if other.Revision != *m.Revision {
			return reject("邻居状态有变化，请重新确认")
		}
		if m.Action == "like" {
			key := "like:" + other.ID
			if slices.Contains(me.Visited, key) {
				return reject("今天已经点过赞了")
			}
			count := 0
			for _, v := range me.Visited {
				if len(v) > 5 && v[:5] == "like:" {
					count++
				}
			}
			if count >= 3 {
				return reject("今天的 3 次点赞已用完")
			}
			me.Visited = append(me.Visited, key)
			me.Harvest++
			other.Likes++
			other.note(me.Name + " 赞了你的庄园")
			text = "已赞 " + other.Name + " · 丰收节 +1"
			me.note(text)
			return Result{true, text}
		} else if m.Action == "aid" {
			if other.Aid != nil {
				return reject("这家已有援卫")
			}
			if slices.Contains(me.Visited, "aid") {
				return reject("今天已派过援卫")
			}
			if slices.Contains(me.Visited, other.ID) {
				return reject("今天潜入过这家，明天再来帮忙")
			}
			if p.Postcard == nil || len(p.Postcard.Guards) == 0 || !p.Postcard.valid() {
				return reject("先布置护卫并同步全村")
			}
			best := p.Postcard.Guards[0]
			for _, g := range p.Postcard.Guards[1:] {
				if g[3] > best[3] {
					best = g
				}
			}
			other.Aid = &Watchmate{From: me.ID, Kind: best[0], Level: best[3]}
			me.Visited = append(me.Visited, "aid", "aid:"+other.ID)
			me.Harvest += 2
			other.record(me.Name + " 派来援卫，守到今晚零点")
			text = "已支援 " + other.Name + " · 丰收节 +2"
		} else if m.Action == "gift" {
			key := "gift:" + other.ID
			if slices.Contains(me.Visited, key) {
				return reject("今天已给这位邻居送过礼")
			}
			me.Visited = append(me.Visited, key)
			me.Harvest++
			me.Rice += 8
			other.Rice += 12
			other.record(me.Name + " 送来 12 米")
			text = "送礼给" + other.Name + "，回礼 +8 米"
		} else {
			revenge := m.Action == "revenge"
			track := slices.Index(me.Tracks, other.ID)
			if revenge && track < 0 {
				return reject("脚印已失效，请刷新鸡栏")
			}
			if !revenge && other.Aid != nil && other.Aid.From == me.ID {
				return reject("正在帮这家守夜，不能潜入")
			}
			if !revenge && slices.Contains(me.Visited, other.ID) {
				return reject("今天已去这家偷过鸡")
			}
			if other.Hens <= 1 || other.Losses >= 2 {
				return reject("这家鸡舍正在保护中")
			}
			guarded := other.Trap
			chance, cost, caught, miss := 60, 8, "抓到了", ""
			if other.Trap {
				chance, cost, caught, miss = 20, 16, "逮贼卡生效", "，逮贼卡未拦住"
			}
			if !revenge && other.Aid != nil {
				chance -= 15
			}
			if me.Rice < cost {
				return reject("米不够承担失手损失，换一家试试")
			}
			outcome := ""
			if m.Action == "sneak" {
				outcome = replaySneak(other, m.Trail)
				if outcome == "" {
					return reject("潜入路线无效，未消耗卡片")
				}
				caught = outcome
			}
			if revenge {
				if m.Hot {
					if !me.fresh(other.ID, now) {
						return reject("加成已过期，脚印保留，请重新确认胜率")
					}
					chance += 15
				}
				chance += 15
				me.Tracks = slices.Delete(me.Tracks, track, track+1)
			} else {
				me.Visited = append(me.Visited, other.ID)
			}
			other.Trap = false
			if outcome == "成功撤离" || (outcome == "" && roll() < chance) {
				me.Hens++
				other.Hens--
				other.Losses++
				if revenge {
					other.record(me.Name + " 追踪脚印，夺回 1 只鸡" + miss)
					text = "反击成功！从" + other.Name + "夺回 1 只鸡"
				} else {
					me.Heists++
					other.Tracks = append(other.Tracks, me.ID)
					event := Incident{Aid: other.Aid, Thief: me.ID, At: now, Revision: other.Revision, Trap: guarded, Watch: other.Watch, Trail: m.Trail}
					other.Incidents = append([]Incident{event}, other.Incidents...)
					other.Incidents = other.Incidents[:min(2, len(other.Incidents))]
					other.record(me.Name + " 偷走 1 只鸡" + miss)
					text = "得手！从" + other.Name + "偷到 1 只鸡"
				}
			} else {
				if !revenge && outcome != "中途撤退" {
					other.Stops++
				}
				me.Rice -= cost
				other.Rice += cost
				other.record(fmt.Sprintf("%s · %s 留下 %d 米", caught, me.Name, cost))
				text = fmt.Sprintf("偷鸡不成蚀把米！赔给%s %d 米", other.Name, cost)
				if outcome != "" {
					text = fmt.Sprintf("%s！赔给%s %d 米", outcome, other.Name, cost)
				}
				if revenge {
					text = fmt.Sprintf("反击失手！赔给%s %d 米", other.Name, cost)
				}
			}
		}
	default:
		return reject("没有这个操作")
	}
	if card {
		p.Plays++
	}
	me.record(text)
	return Result{true, text}
}
