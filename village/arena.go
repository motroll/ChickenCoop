package main

import (
	"fmt"
	"math"
	"reflect"
	"slices"
	"sort"
)

// A published entry freezes one adult and its four equipped slots for this season.
// Computed attributes, results, standings and titles never come from the caller.
type ArenaEntry struct {
	CallSign int    `json:"callSign"`
	Breed    string `json:"breed"`
	Talent   string `json:"talent,omitempty"`
	Mutation string `json:"mutation,omitempty"`
	Love     int    `json:"love"`
	Waves    int    `json:"waves"`
	Bosses   int    `json:"bosses"`
	Gear     []int  `json:"gear"` // crown, claw, armour, boots: 0 empty, 1..3 grades
	Skills   []int  `json:"skills"`
	Tactic   int    `json:"tactic"`
	Trait    *int   `json:"trait,omitempty"`
}

type ArenaOrder struct {
	Day      int        `json:"day"`
	Own      int        `json:"own"`
	Attack   int        `json:"attack"`
	Actor    string     `json:"actor"`
	Pick     *ArenaPick `json:"pick,omitempty"`
	Training int        `json:"training"`
}

type ArenaReport struct {
	Rival   string    `json:"rival"`
	At      int64     `json:"at"`
	Home    bool      `json:"home"`
	Return  bool      `json:"return"`
	Won     bool      `json:"won"`
	Gain    int       `json:"gain"`
	Names   [2]int    `json:"names"`
	Breeds  [2]string `json:"breeds"`
	Tactics [2]int    `json:"tactics"`
	// Each frame is the HP after one round, from the attacker's perspective, including round zero.
	Frames [][2]int `json:"frames"`
}

type ArenaState struct {
	Pick     *ArenaPick    `json:"pick,omitempty"`
	Training int           `json:"training"`
	Season   int           `json:"season"`
	Revision int           `json:"revision"`
	Entry    ArenaEntry    `json:"entry"`
	Points   int           `json:"points"`
	Wins     int           `json:"wins"`
	Fought   []string      `json:"fought,omitempty"`
	Returned []string      `json:"returned,omitempty"`
	Claims   []string      `json:"claims,omitempty"`
	Reports  []ArenaReport `json:"reports,omitempty"`
}

type ArenaRow struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Revision int    `json:"revision"`
	Breed    string `json:"breed"`
	Power    int    `json:"power"`
	Points   int    `json:"points"`
	Wins     int    `json:"wins"`
	Tier     string `json:"tier"`
	Next     int    `json:"next"`
	Champion int    `json:"champion,omitempty"`
}

type ArenaBoard struct {
	Inventory ArenaInventory `json:"inventory"`
	Season    int            `json:"season"`
	Ends      int            `json:"ends"`
	Remaining int            `json:"remaining"`
	Self      *ArenaState    `json:"self,omitempty"`
	Rows      []ArenaRow     `json:"rows"`
}

var arenaBreeds = []string{"common", "gold", "rainbow", "diamond"}

func (e ArenaEntry) valid() bool {
	if e.CallSign < 0 || e.CallSign >= 256 || !slices.Contains(arenaBreeds, e.Breed) || e.Tactic < 0 || e.Tactic > 2 || len(e.Gear) != 4 || len(e.Skills) > 2 || e.Love < 0 || e.Love > 100 || e.Waves < 0 || e.Waves > 125 || e.Bosses < 0 || e.Bosses > 10 {
		return false
	}
	if !slices.Contains([]string{"", "prolific", "fortune", "brave", "mother", "lucky", "phoenix"}, e.Talent) || !slices.Contains([]string{"", "fortune", "thunder", "frost", "fighter", "phoenix", "king"}, e.Mutation) {
		return false
	}
	if e.Trait != nil && (*e.Trait < 0 || *e.Trait > 2) {
		return false
	}
	for _, g := range e.Gear {
		if g < 0 || g > 3 {
			return false
		}
	}
	for i, x := range e.Skills {
		if x < 0 || x > 3 || slices.Contains(e.Skills[:i], x) {
			return false
		}
	}
	return true
}

type arenaStats struct{ power, speed, stamina, spirit int }

func (e ArenaEntry) stats() arenaStats {
	b := slices.Index(arenaBreeds, e.Breed)
	a := arenaStats{8 + b*4 + e.Bosses/2, 8 + b*3, 10 + b*4, 8 + b*3 + e.Waves/25 + 2*(e.Love/50)}
	switch e.Talent {
	case "brave":
		a.power += 5
	case "prolific":
		a.stamina += 4
	case "fortune":
		a.spirit += 3
	case "mother":
		a.stamina += 3
		a.spirit++
	case "lucky":
		a.spirit += 4
	case "phoenix":
		a.stamina += 5
		a.spirit += 2
	}
	switch e.Mutation {
	case "fighter":
		a.power += 8
	case "thunder":
		a.power += 4
		a.speed += 3
	case "frost":
		a.speed += 5
	case "king":
		a.power += 6
		a.stamina += 5
		a.spirit += 5
	case "phoenix":
		a.stamina += 8
	case "fortune":
		a.spirit += 4
	}
	// Personality is server-derived from the authenticated arena catalogue.
	// A nil value keeps legacy frozen entries at their original stats.
	if e.Trait != nil {
		switch *e.Trait {
		case 0:
			a.speed += 4 // 胆小：先手与闪避
		case 1:
			a.stamina += 10 // 护雏：更能扛
		case 2:
			a.power += 5 // 贪吃：啄击更重
		}
	}
	bonus := func(slot, value int) int { return (value*[4]int{0, 10, 17, 28}[e.Gear[slot]] + 5) / 10 }
	a.power += bonus(0, 1) + bonus(1, 4)
	a.spirit += bonus(0, 3)
	a.stamina += bonus(2, 5)
	a.speed += bonus(3, 3)
	return a
}
func (a arenaStats) might() int {
	return (20*a.power + 15*a.speed + 12*a.stamina + 13*a.spirit + 5) / 10
}

// Both sides play by the same rules, including all four skills. No interactive cheers in asynchronous fights.
func arenaFight(a, b ArenaEntry, roll func() int) (bool, [][2]int) {
	team := [2]ArenaEntry{a, b}
	stats := [2]arenaStats{a.stats(), b.stats()}
	full := [2]int{48 + 6*stats[0].stamina, 48 + 6*stats[1].stamina}
	hp := full
	frames := [][2]int{hp}
	for round := 1; round <= 40; round++ {
		first := 0
		if stats[1].speed > stats[0].speed || (stats[1].speed == stats[0].speed && roll() < 50) {
			first = 1
		}
		for _, i := range []int{first, 1 - first} {
			j := 1 - i
			me, foe := team[i], team[j]
			hit := min(950, max(480, 740+24*(stats[i].speed-stats[j].speed)))
			if me.Tactic == 0 {
				hit -= 80
			}
			if foe.Tactic == 2 {
				hit -= 120
			}
			if slices.Contains(foe.Skills, 2) {
				hit -= 100
			}
			if roll()*10 >= hit {
				continue
			}
			crit := roll()*10 < min(340, 50+stats[i].spirit*12)
			raw := float64(stats[i].power) * 1.45 * (.86 + float64(roll())*.0028)
			if crit {
				raw *= 1.8
			}
			d := math.Round(raw)
			if me.Tactic == 0 {
				d = math.Round(d * 1.28)
			} else if me.Tactic == 1 {
				d = math.Round(d * .86)
			}
			if foe.Tactic == 1 {
				d = math.Round(d * .75)
			}
			if round == 1 && slices.Contains(me.Skills, 0) {
				d = math.Round(d * 1.8)
			}
			if hp[i]*10 <= full[i]*3 && slices.Contains(me.Skills, 3) {
				d = math.Round(d * 1.4)
			}
			if round%3 == 0 && slices.Contains(foe.Skills, 1) {
				d = math.Round(d * .6)
			}
			hp[j] = max(0, hp[j]-int(d))
			if hp[j] == 0 {
				break
			}
		}
		frames = append(frames, hp)
		if hp[0] == 0 || hp[1] == 0 {
			break
		}
	}
	// At the limit compare remaining percentages. Exact ties favour the holder.
	return hp[0]*full[1] > hp[1]*full[0], frames
}

func arenaTier(points int) (string, int) {
	names := [...]string{"青铜", "白银", "黄金", "钻石", "王者"}
	for i, n := range []int{50, 125, 250, 450} {
		if points < n {
			return names[i], n
		}
	}
	return names[4], 0
}
func arenaRows(users database) []ArenaRow {
	rows := []ArenaRow{}
	for _, p := range users {
		if a := p.Arena; a != nil {
			tier, next := arenaTier(a.Points)
			rows = append(rows, ArenaRow{p.Farm.ID, p.Farm.Name, a.Revision, a.Entry.Breed, a.Entry.stats().might(), a.Points, a.Wins, tier, next, p.Farm.Champion})
		}
	}
	sort.Slice(rows, func(i, j int) bool {
		a, b := rows[i], rows[j]
		if a.Points != b.Points {
			return a.Points > b.Points
		}
		if a.Wins != b.Wins {
			return a.Wins > b.Wins
		}
		return a.ID < b.ID
	})
	return rows
}

const arenaLimit = 5

func arenaBoard(users database, p *Player, day int) ArenaBoard {
	left := arenaLimit
	if a := p.Arena; a != nil {
		left -= len(a.Fought) + len(a.Returned)
	}
	season := seasonNumber(day)
	end := seasonEpoch + season*seasonLength
	return ArenaBoard{Inventory: inventory(p.Farm.ID, p.Ledger.Training), Season: season, Ends: end, Remaining: left, Self: p.Arena, Rows: arenaRows(users)}
}

// Run on the detached transaction before admitting the first action of a new season.
func closeArenaSeason(users database, season int) bool {
	past := database{}
	for k, p := range users {
		if p.Arena != nil && p.Arena.Season < season {
			past[k] = p
		}
	}
	if len(past) == 0 {
		return false
	}
	rows := arenaRows(past)
	for _, p := range past {
		if p.Farm.ID == rows[0].ID && p.Arena.Wins > 0 {
			p.Farm.Champion = p.Arena.Season
			p.Farm.note(fmt.Sprintf("第 %d 赛季擂主 · 获得金羽王冠", p.Arena.Season))
		}
		p.Arena = nil
	}
	return true
}
func (p *Player) compete(users database, m Move, day int, now int64, roll func() int) Result {
	o := m.Arena
	if o == nil || o.Day != day || seasonNumber(day) < 1 {
		return reject("赛程已变，请刷新擂台")
	}
	if o.Actor != p.Farm.ID || o.Attack < 0 || o.Attack > 2 {
		return reject("请用自己的参赛身份和有效战术")
	}
	if p.Progress == nil || p.Progress.Level < 6 {
		return reject("农场 6 级开放真人赛")
	}
	a := p.Arena
	if a == nil && o.Own != 0 || a != nil && (o.Own != a.Revision || a.Season != seasonNumber(day)) {
		return reject("我的阵容已变，请刷新确认")
	}
	if m.Action == "arenaPost" {
		if *m.Target != "" || *m.Revision != 0 || o.Training != p.Ledger.Training {
			return reject("参赛名册已变化，请重新选择")
		}
		e, ok := inventory(p.Farm.ID, p.Ledger.Training).resolve(o.Pick, o.Attack)
		if !ok {
			return reject("参赛鸡、装备或技能不在你的名册中")
		}
		if a != nil && reflect.DeepEqual(e, a.Entry) && o.Pick.Bird == a.Pick.Bird {
			return reject("阵容没有变化，无需重复发布")
		}
		if a == nil {
			a = &ArenaState{Season: seasonNumber(day)}
			p.Arena = a
		}
		a.Training = p.Ledger.Training
		a.Pick = &ArenaPick{Bird: o.Pick.Bird, Parts: slices.Clone(o.Pick.Parts), Skills: slices.Clone(e.Skills)}
		a.Entry = e
		a.Revision++
		return Result{true, "阵容已发布 · 离线也能守擂"}
	}
	if a == nil {
		return reject("请先发布防守阵容")
	}
	if o.Pick != nil || o.Training != 0 || *m.Target == p.Farm.ID || *m.Revision < 1 {
		return reject("挑战目标或战术无效")
	}
	var rival *Player
	for _, q := range users {
		if q.Farm.ID == *m.Target {
			rival = q
			break
		}
	}
	if rival == nil || rival.Arena == nil || rival.Arena.Season != a.Season || rival.Arena.Revision != *m.Revision {
		return reject("对手阵容有变化，请重新确认")
	}
	if len(a.Fought)+len(a.Returned) >= arenaLimit {
		return reject("今日五次挑战已用完")
	}
	attacker, ownOK := p.verifiedEntry()
	defender, rivalOK := rival.verifiedEntry()
	if !ownOK || !rivalOK {
		return reject("阵容尚未认证，请重新发布")
	}
	id := rival.Farm.ID
	b := rival.Arena
	revenge := m.Action == "arenaReturn"
	if revenge {
		idx := slices.Index(a.Claims, id)
		if idx < 0 || slices.Contains(a.Returned, id) {
			return reject("没有可用的复仇机会")
		}
		a.Claims = slices.Delete(slices.Clone(a.Claims), idx, idx+1)
		a.Returned = append(slices.Clone(a.Returned), id)
	} else {
		if slices.Contains(a.Fought, id) {
			return reject("今天已挑战过这位庄主")
		}
		a.Fought = append(slices.Clone(a.Fought), id)
	}
	attacker.Tactic = o.Attack
	won, frames := arenaFight(attacker, defender, roll)
	p.Ledger.Training = min(maxTraining, p.Ledger.Training+1)
	if won && !revenge && !slices.Contains(b.Claims, p.Farm.ID) {
		b.Claims = append(slices.Clone(b.Claims), p.Farm.ID)
	}
	report := ArenaReport{At: now, Return: revenge, Names: [2]int{attacker.CallSign, defender.CallSign}, Breeds: [2]string{attacker.Breed, defender.Breed}, Tactics: [2]int{o.Attack, defender.Tactic}, Frames: frames}
	record := func(q *Player, opponent *Player, home bool) string {
		state := q.Arena
		r := report
		r.Home = home
		r.Won = won != home
		r.Rival = opponent.Farm.ID
		previous, _ := arenaTier(state.Points)
		result := "落败"
		if r.Won {
			result = "获胜"
			r.Gain = 25
			if home {
				r.Gain = 8
			}
			state.Points += r.Gain
			state.Wins++
		}
		state.Reports = append([]ArenaReport{r}, state.Reports...)
		state.Reports = state.Reports[:min(len(state.Reports), 8)]
		title := "挑战"
		if revenge {
			title = "复仇"
		}
		if home {
			title = "守擂"
		}
		text := fmt.Sprintf("%s%s · %s · +%d 分", title, result, opponent.Farm.Name, r.Gain)
		if tier, _ := arenaTier(state.Points); tier != previous {
			text += " · 晋升" + tier
		}
		q.Farm.note(text)
		return text
	}
	text := record(p, rival, false)
	record(rival, p, true)
	return Result{true, text}
}
