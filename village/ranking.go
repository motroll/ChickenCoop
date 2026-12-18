package main

import (
	"slices"
	"sort"
	"time"
)

// Only this small, bounded preview is shared. A row is [guard kind, x, y, level].
type Postcard struct {
	Decor  []int `json:"decor,omitempty"`
	Season int   `json:"season,omitempty"`
	Points int   `json:"points,omitempty"`
	Skin   int   `json:"skin,omitempty"`
	// Adult then chick counts in common/gold/rainbow/diamond order. Nil for legacy farms.
	Flock   []int    `json:"flock,omitempty"`
	Rare    int      `json:"rare,omitempty"`
	Scene   int      `json:"scene,omitempty"`
	Chapter int      `json:"chapter"`
	Birds   int      `json:"birds"`
	Guards  [][4]int `json:"guards"`
}
type Standing struct {
	Prosperity int       `json:"prosperity"`
	Score      int       `json:"score"`
	Value      int       `json:"value"`
	Power      int       `json:"power"`
	ID         string    `json:"id"`
	Name       string    `json:"name"`
	Best       int       `json:"best"`
	Level      int       `json:"level"`
	Nest       int       `json:"nest"`
	Preview    *Postcard `json:"preview"`
}

func (c *Postcard) valid() bool {
	// Nine plots with ground, building and ornament in that order. No inventory is shared.
	if c.Decor != nil && len(c.Decor) != 27 {
		return false
	}
	for i, id := range c.Decor {
		if id < 0 || id > 60 || (id != 0 && (id-1)%12/4 != i%3) {
			return false
		}
	}
	if c.Season < 0 || c.Season > 4000000 || c.Points < 0 || c.Points > 1580 || c.Skin < 0 || c.Skin > 3 {
		return false
	}
	if c.Scene < 0 || c.Scene > 4 || c.Chapter < 0 || c.Chapter > 5 || c.Birds < 0 || c.Birds > 9999 || c.Guards == nil || len(c.Guards) > 24 {
		return false
	}
	if c.Flock != nil {
		if len(c.Flock) != 8 || c.Rare < 0 || c.Rare > c.Birds {
			return false
		}
		total := 0
		for _, n := range c.Flock {
			if n < 0 || n > 9999 {
				return false
			}
			total += n
		}
		if total != c.Birds {
			return false
		}
	} else if c.Rare != 0 {
		return false
	}
	for _, g := range c.Guards {
		if g[0] < 0 || g[0] >= 8 || g[1] < -640 || g[1] > 640 || g[2] < -360 || g[2] > 360 || g[3] < 1 || g[3] > 5 {
			return false
		}
	}
	return true
}
func sameCard(a, b *Postcard) bool {
	return a != nil && slices.Equal(a.Decor, b.Decor) && a.Skin == b.Skin && a.Season == b.Season && a.Points == b.Points && slices.Equal(a.Flock, b.Flock) && a.Rare == b.Rare && a.Scene == b.Scene && a.Birds == b.Birds && a.Chapter == b.Chapter && slices.Equal(a.Guards, b.Guards)
}

const seasonLength = 28

var seasonEpoch = int(time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC).Unix() / 86400)

func seasonNumber(day int) int {
	if day < seasonEpoch {
		return 0
	}
	return 1 + (day-seasonEpoch)/seasonLength
}
func standings(users database, day int) []Standing {
	season := seasonNumber(day)
	rows := make([]Standing, 0, len(users))
	for _, p := range users {
		if p.Progress == nil || p.Postcard == nil || !p.Postcard.valid() {
			continue
		}
		power, _ := p.Postcard.strength()
		score := 0
		if season > 0 && p.Postcard.Season == season {
			score = p.Postcard.Points
		}
		rows = append(rows, Standing{Prosperity: p.Progress.prosperity(), Score: score, Value: p.Postcard.value(), Power: power, ID: p.Farm.ID, Name: p.Farm.Name, Best: p.Progress.BestWave, Level: p.Progress.Level, Nest: p.Progress.NestLevel, Preview: p.Postcard})
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].Best != rows[j].Best {
			return rows[i].Best > rows[j].Best
		}
		if rows[i].Level != rows[j].Level {
			return rows[i].Level > rows[j].Level
		}
		return rows[i].ID < rows[j].ID
	})
	return rows
}

func (c *Postcard) value() int {
	if len(c.Flock) != 8 {
		return c.Birds * 10
	}
	v := c.Rare * 50
	for i, n := range c.Flock {
		v += n * [8]int{10, 30, 60, 100, 5, 15, 30, 50}[i]
	}
	return v
}

// GUARD_KEYS order. Display only; these points never affect village payouts.
func (c *Postcard) strength() (int, [3]int) {
	total := 0
	var teams [3]int
	if c != nil {
		for _, g := range c.Guards {
			points := [8]int{35, 45, 20, 75, 120, 105, 145, 190}[g[0]] * (g[3] + 1) / 2
			teams[[8]int{0, 1, 2, 1, 1, 2, 0, 0}[g[0]]] += points
			total += points
		}
	}
	return total, teams
}
