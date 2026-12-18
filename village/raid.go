package main

import (
	"fmt"
	"sort"
	"strconv"
)

// All receipts and awards live in the same atomic snapshot as the yards.
type Raid struct {
	LastTeam int  `json:"lastTeam"` // 1..3; zero before the first sortie
	Broken   bool `json:"broken"`
	Paid     int  `json:"paid"`
	Week     int  `json:"week"`
	Damage   int  `json:"damage"`
	Today    int  `json:"today"`
	Bonus    bool `json:"bonus"`
}
type Contributor struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Damage int    `json:"damage"`
}
type Weekly struct {
	Base    [3]int        `json:"base"`
	Boosts  [3]int        `json:"boosts"`
	Ore     int           `json:"ore"`
	Cards   int           `json:"cards"`
	Day     int           `json:"day"`
	Week    int           `json:"week"`
	Kind    int           `json:"kind"`
	Weak    int           `json:"weak"`
	Hits    [3]int        `json:"hits"`
	Left    int           `json:"left"`
	Damage  int           `json:"damage"`
	Total   int           `json:"total"`
	Health  int           `json:"health"`
	Leaders []Contributor `json:"leaders"`
}

const raidHP = 2400

func (p *Player) weekly(data database, day int) Weekly {
	// 1970-01-01 was Thursday. Day is the server's Beijing calendar day.
	week := (day + 3) / 7
	w := Weekly{Ore: p.RaidOre, Cards: p.RaidCards, Day: day, Week: week, Kind: week % 3, Left: 3, Health: raidHP, Leaders: []Contributor{}}
	for _, q := range data {
		if q.Raid.Week != week || q.Raid.Damage == 0 {
			continue
		}
		w.Total += q.Raid.Damage
		w.Leaders = append(w.Leaders, Contributor{q.Farm.ID, q.Farm.Name, q.Raid.Damage})
		if p == q {
			w.Damage = q.Raid.Damage
			w.Left -= q.Raid.Today
		}
	}
	sort.Slice(w.Leaders, func(i, j int) bool {
		a, b := w.Leaders[i], w.Leaders[j]
		if a.Damage == b.Damage {
			return a.ID < b.ID
		}
		return a.Damage > b.Damage
	})
	w.Weak = (w.Kind + 3 - w.Left) % 3
	// Village squads rotate daily for everyone. Never use a local save or a
	// display-only postcard to determine eligibility, rewards or contribution.
	for i := range w.Base {
		w.Base[i] = 200 + 10*((day+i)%3)
		hit := w.Base[i]
		// The best applicable tactic wins. Never multiply two bonuses together.
		switch {
		case i == w.Weak:
			w.Boosts[i] = 50
		case w.Left == 3:
			// A new day or week starts with no previous formation.
		case w.Kind == 0 && i+1 == p.Raid.LastTeam:
			w.Boosts[i] = 40
		case w.Kind == 1 && p.Raid.LastTeam != 0 && i+1 != p.Raid.LastTeam:
			w.Boosts[i] = 25
		case w.Kind == 2 && p.Raid.Broken:
			w.Boosts[i] = 60
		}
		w.Hits[i] = hit * (100 + w.Boosts[i]) / 100
	}
	return w
}
func (p *Player) strike(data database, m Move, day int) Result {
	w := p.weekly(data, day)
	if *m.Revision != day {
		return reject("已跨日，请刷新后重新出战")
	}
	if w.Left <= 0 {
		return reject("今日已出战 3 次，明日再来")
	}
	team, _ := strconv.Atoi(*m.Target)
	hit := w.Hits[team]
	if p.Raid.Week != w.Week {
		p.Raid = Raid{Week: w.Week}
	}
	p.Raid.Damage += hit
	p.Raid.Today++
	p.Raid.LastTeam = team + 1
	p.Raid.Broken = team == w.Weak
	rice := hit / 20
	p.Farm.Rice += rice
	text := fmt.Sprintf("出战造成 %d 伤害，获得 %d 米", hit, rice)
	if w.Damage < 300 && p.Raid.Damage >= 300 {
		p.Farm.Hens++
		text += " · 贡献达标 +1 鸡"
	}
	text += p.grantRaidPrizes()
	// Every contributor, including offline farms and late arrivals, gets the first-clear award once.
	if w.Total+hit >= raidHP {
		for _, q := range data {
			if q.Raid.Week != w.Week || q.Raid.Damage <= 0 || q.Raid.Bonus {
				continue
			}
			q.Raid.Bonus = true
			q.Farm.Hens++
			if q == p {
				text += " · 全村首胜 +1 鸡"
			} else {
				q.Farm.record("每周首领 · 全村首胜，获得 1 只鸡")
			}
		}
	}
	p.Farm.record(text)
	return Result{true, text}
}

// Also settle a qualifying pre-upgrade record even if today's sorties are exhausted.
func (p *Player) grantRaidPrizes() string {
	text := ""
	if p.Raid.Damage >= 600 && p.Raid.Paid < 1 {
		p.Raid.Paid = 1
		p.RaidOre++
		text += " · 星砂 +1"
	}
	if p.Raid.Damage >= 1200 && p.Raid.Paid < 2 {
		p.Raid.Paid = 2
		p.RaidCards++
		text += " · 金羽卡 +1"
	}
	return text
}
