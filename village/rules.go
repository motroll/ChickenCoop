package main

import (
	"fmt"
	"slices"
)

// Keep the wire format compatible with assets/scripts/Village.ts and village-data.json.
type Neighbor struct {
	Watch    int    `json:"watch,omitempty"`
	ID       string `json:"id"`
	Name     string `json:"name"`
	Hens     int    `json:"hens"`
	Trap     bool   `json:"trap"`
	Losses   int    `json:"losses"`
	Revision int    `json:"revision"`
}

// Evidence is private to the owner. Preserve the patrol inputs from before the theft.
type Incident struct {
	Thief    string `json:"thief"`
	At       int64  `json:"at"`
	Revision int    `json:"revision"`
	Trap     bool   `json:"trap"`
	Watch    int    `json:"watch"`
	Trail    string `json:"trail,omitempty"`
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
	Incidents []Incident `json:"incidents,omitempty"`
	Tracks    []string   `json:"tracks,omitempty"`
	Neighbor
	Rice    int      `json:"rice"`
	Day     int      `json:"day"`
	Visited []string `json:"visited"`
	Logs    []string `json:"logs"`
}
type Move struct {
	Hot      bool    `json:"hot,omitempty"`
	Trail    string  `json:"trail,omitempty"`
	Action   string  `json:"action"`
	Target   *string `json:"target"`
	Revision *int    `json:"revision"`
	Seq      int     `json:"seq"`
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
func (y *Yard) record(text string) {
	y.Logs = append([]string{text}, y.Logs...)
	y.Logs = y.Logs[:min(8, len(y.Logs))]
	y.Revision++
}
func (m Move) valid() bool {
	if m.Hot && m.Action != "revenge" {
		return false
	}
	if m.Target == nil || m.Revision == nil || *m.Revision < 0 || m.Seq < 1 || len(*m.Target) > 12 {
		return false
	}
	if m.Action == "sneak" {
		return len(m.Trail) > 0 && len(m.Trail) <= 300
	}
	if m.Trail != "" {
		return false
	}
	switch m.Action {
	case "raid":
		return *m.Target == "0" || *m.Target == "1" || *m.Target == "2"
	case "gift", "steal", "take", "trap", "revenge":
		return true
	}
	return false
}
func reject(text string) Result { return Result{Text: text} }
func (p *Player) resolve(m Move, other *Yard, roll func() int, now int64) Result {
	me := &p.Farm
	card := m.Action != "take" && m.Action != "revenge"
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
	case "gift", "steal", "sneak", "revenge":
		if other == nil || other.ID == me.ID {
			return reject("请选择其他鸡舍")
		}
		if other.Revision != *m.Revision {
			return reject("邻居状态有变化，请重新确认")
		}
		if m.Action == "gift" {
			key := "gift:" + other.ID
			if slices.Contains(me.Visited, key) {
				return reject("今天已给这位邻居送过礼")
			}
			me.Visited = append(me.Visited, key)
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
					other.Tracks = append(other.Tracks, me.ID)
					event := Incident{Thief: me.ID, At: now, Revision: other.Revision, Trap: guarded, Watch: other.Watch, Trail: m.Trail}
					other.Incidents = append([]Incident{event}, other.Incidents...)
					other.Incidents = other.Incidents[:min(2, len(other.Incidents))]
					other.record(me.Name + " 偷走 1 只鸡" + miss)
					text = "得手！从" + other.Name + "偷到 1 只鸡"
				}
			} else {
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
