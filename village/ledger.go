package main

import "fmt"

// Only server events can mutate this account. Value fields keep the detached
// transaction independent of the published world, including on failed saves.
type FarmLedger struct {
	Version  int     `json:"version"`
	Gold     int     `json:"gold"`
	Produced int     `json:"produced"`
	Paid     int     `json:"paid"`  // cumulative withdrawals to the local run
	Gear     [54]int `json:"gear"`  // Workshop ID - 1, lifetime grants
	Birds    [6]int  `json:"birds"` // Adventure.MUTATION_KEYS, lifetime grants
	Forge    int     `json:"forge"`
	Hatch    int     `json:"hatch"`
	Pity     int     `json:"pity"`
	Last     int64   `json:"last"`
	Day      int     `json:"day"`
	Daily    int     `json:"daily"`
	Season   int     `json:"season"`
	Points   int     `json:"points"`
	Prizes   int     `json:"prizes"`
}

const (
	farmStart  = 120
	farmCap    = 999999
	farmTick   = 120
	farmWindow = 8 * 3600
	farmMax    = 1000000000
	farmSale   = 1
	farmSmith  = 2
	farmBreed  = 4
	farmRaid   = 8
	farmDuel   = 16
)

func farmTier(points int) int {
	for i, goal := range [...]int{30, 180, 380, 660, 1000} {
		if points < goal {
			return i
		}
	}
	return 5
}
func (l FarmLedger) valid() bool {
	if l.Version == 0 {
		return l == (FarmLedger{})
	}
	if l.Version != 1 || l.Last <= 0 || l.Day < 0 || l.Season != seasonNumber(l.Day) || l.Points < 0 || l.Points > 1580 || l.Daily < 0 || l.Daily > 31 || l.Pity < 0 || l.Pity >= 12 {
		return false
	}
	for _, n := range []int{l.Gold, l.Paid, l.Produced, l.Forge, l.Hatch, l.Prizes} {
		if n < 0 || n > farmMax {
			return false
		}
	}
	if l.Gold > farmCap || l.Paid%45 != 0 || l.Gold+l.Paid+60*l.Forge+90*l.Hatch != farmStart+l.Produced {
		return false
	}
	gear, birds := 0, 0
	for i, n := range l.Gear {
		if n < 0 || n > farmMax || n > 0 && i%6 < 4 {
			return false
		}
		gear += n
	}
	for _, n := range l.Birds {
		if n < 0 || n > farmMax {
			return false
		}
		birds += n
	}
	return gear == l.Forge+l.Prizes && birds == l.Hatch
}

// A legacy save has no verifiable balances. Start its clock at first contact,
// never at an uploaded save timestamp. No retroactive credit across seasons.
func (l *FarmLedger) sync(now int64, day int) {
	if l.Version == 0 {
		*l = FarmLedger{Version: 1, Gold: farmStart, Last: now, Day: day, Season: seasonNumber(day)}
		return
	}
	if day < l.Day || now < l.Last {
		return
	}
	if day > l.Day {
		l.Day, l.Daily = day, 0
		if season := seasonNumber(day); season > l.Season {
			l.Season, l.Points = season, 0
		}
	}
	ticks := (now - l.Last) / farmTick
	if ticks == 0 {
		return
	}
	l.Last += ticks * farmTick // discard excess rather than banking it for retries
	gain := min(int(min(ticks, farmWindow/farmTick))*(6+min(4, l.Hatch)), farmCap-l.Gold, farmMax-l.Produced)
	l.Gold += gain
	l.Produced += gain
	if gain > 0 && int((l.Last+8*3600)/86400) == day {
		l.award(farmSale)
	}
}

func (l *FarmLedger) award(event int) {
	if l.Season == 0 || l.Daily&event != 0 {
		return
	}
	l.Daily |= event
	old := farmTier(l.Points)
	l.Points = min(1580, l.Points+map[int]int{farmSale: 15, farmSmith: 15, farmBreed: 15, farmRaid: 10, farmDuel: 5}[event])
	for rank := old + 1; rank <= farmTier(l.Points); rank++ {
		if rank == 3 || rank == 5 {
			id := [...]int{47, 17, 23}[(l.Season-1)%3]
			if rank == 5 {
				id++
			}
			l.Gear[id-1]++
			l.Prizes++
		}
	}
}
func farmMove(action string) bool {
	return action == "farmGold" || action == "farmForge" || action == "farmHatch"
}
func (p *Player) order(m Move, day int, roll func() int) Result {
	l := &p.Account
	if *m.Target != p.Farm.ID || *m.Revision != day || day != l.Day {
		return reject("农场或日期已变，请刷新账本")
	}
	cost := map[string]int{"farmGold": 45, "farmForge": 60, "farmHatch": 90}[m.Action]
	if cost == 0 || l.Gold < cost {
		return reject("农场金币不足，稍后收蛋再试")
	}
	l.Gold -= cost
	switch m.Action {
	case "farmGold":
		l.Paid += 45
		return Result{true, "本局军费 +45G"}
	case "farmForge":
		// Nine original workshop designs, legendary or mythic.
		design := roll()
		id := design*9/100*6 + 5
		if roll() < 10 {
			id++
		}
		l.Gear[id-1]++
		l.Forge++
		l.award(farmSmith)
		return Result{true, fmt.Sprintf("锻造完成 · 装备 #%d", id)}
	case "farmHatch":
		r := roll()
		i := 0
		for _, cut := range [...]int{30, 55, 75, 90, 98} {
			if r >= cut {
				i++
			}
		}
		l.Pity++
		if l.Pity == 12 || i == 5 {
			i = 5
			l.Pity = 0
		}
		l.Birds[i]++
		l.Hatch++
		l.award(farmBreed)
		return Result{true, "孵出" + [...]string{"财神鸡", "雷神鸡", "冰晶鸡", "战斗鸡", "凤凰鸡", "七彩鸡王"}[i]}
	}
	return reject("无效的农场操作")
}

// A relative copy for the public board; legacy postcard claims are never evidence.
func (p *Player) verifiedCard(day int) Postcard {
	c := *p.Postcard
	c.Season, c.Points = seasonNumber(day), 0
	l := p.Account
	if c.Season > 0 && l.Season == c.Season {
		c.Points = l.Points
	}
	c.Rare = min(9997, l.Hatch)
	c.Birds = 2 + c.Rare
	c.Flock = []int{c.Birds, 0, 0, 0, 0, 0, 0, 0}
	return c
}
