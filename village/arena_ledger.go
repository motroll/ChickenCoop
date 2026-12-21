package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
)

// The only sources of training are the server's daily check-in and settled
// outbound bouts. A login or a retry cannot import offline save data.
const maxTraining = 40

type ArenaLedger struct {
	Training int `json:"training"`
	LastDay  int `json:"lastDay"`
}

func (l *ArenaLedger) attend(day int) bool {
	if day <= l.LastDay || l.Training >= maxTraining {
		return false
	}
	if l.LastDay != 0 {
		l.Training++
	}
	l.LastDay = day
	return true
}

type ArenaBird struct {
	ID       string `json:"id"`
	CallSign int    `json:"callSign"`
	Breed    string `json:"breed"`
	Talent   string `json:"talent"`
	Mutation string `json:"mutation,omitempty"`
	Love     int    `json:"love"`
	Waves    int    `json:"waves"`
	Bosses   int    `json:"bosses"`
	Trait    int    `json:"trait"`
}
type ArenaPart struct {
	ID    string `json:"id"`
	Grade int    `json:"grade"`
}
type ArenaInventory struct {
	Training int          `json:"training"`
	Birds    []ArenaBird  `json:"birds"`
	Parts    [4]ArenaPart `json:"parts"`
	Skills   []int        `json:"skills"`
}

// Permanent unlocks are derived, never imported or individually credited.
// Inventory v1 has one item per slot, upgraded in place. Empty string = unequipped.
func inventory(owner string, training int) ArenaInventory {
	seed := sha256.Sum256([]byte(owner))
	inv := ArenaInventory{Training: training, Skills: []int{0, 1}}
	for i, b := range []struct {
		unlock                  int
		breed, talent, mutation string
	}{
		{0, "common", "brave", ""}, {0, "common", "mother", ""},
		{5, "gold", "fortune", "thunder"}, {15, "rainbow", "lucky", "frost"}, {30, "diamond", "phoenix", "king"},
	} {
		if training < b.unlock {
			break
		}
		id := fmt.Sprintf("%s/b%d", owner, i)
		trait := (int(seed[1]) + i) % 3
		inv.Birds = append(inv.Birds, ArenaBird{
			ID: id, CallSign: (int(seed[0]) + i*29) % 256,
			Breed: b.breed, Talent: b.talent, Mutation: b.mutation, Trait: trait,
			Love: min(training*5, 100), Waves: min(training*4, 125), Bosses: min(training/3, 10),
		})
	}
	for slot := range inv.Parts {
		grade := 1
		if training >= 3+slot*2 {
			grade++
		}
		if training >= 16+slot*4 {
			grade++
		}
		inv.Parts[slot] = ArenaPart{fmt.Sprintf("%s/p%d/%d", owner, slot, grade), grade}
	}
	if training >= 2 {
		inv.Skills = append(inv.Skills, 2)
	}
	if training >= 10 {
		inv.Skills = append(inv.Skills, 3)
	}
	return inv
}

// Only identifiers are accepted on the wire. Stats and attached traits are
// reconstructed from the authenticated player's catalogue, even for defence.
type ArenaPick struct {
	Bird   string   `json:"bird"`
	Parts  []string `json:"parts"`
	Skills []int    `json:"skills"`
}

func (inv ArenaInventory) resolve(pick *ArenaPick, tactic int) (ArenaEntry, bool) {
	if pick == nil || len(pick.Parts) != 4 || pick.Skills == nil || len(pick.Skills) > 2 {
		return ArenaEntry{}, false
	}
	idx := slices.IndexFunc(inv.Birds, func(b ArenaBird) bool { return b.ID == pick.Bird })
	if idx < 0 {
		return ArenaEntry{}, false
	}
	bird := inv.Birds[idx]
	trait := bird.Trait
	e := ArenaEntry{
		CallSign: bird.CallSign, Breed: bird.Breed, Talent: bird.Talent, Mutation: bird.Mutation,
		Love: bird.Love, Waves: bird.Waves, Bosses: bird.Bosses, Tactic: tactic, Trait: &trait,
		Gear: make([]int, 4), Skills: slices.Clone(pick.Skills),
	}
	for slot, id := range pick.Parts {
		if id == "" {
			continue
		}
		part := inv.Parts[slot]
		if id != part.ID {
			return ArenaEntry{}, false
		}
		e.Gear[slot] = part.Grade
	}
	for _, skill := range pick.Skills {
		if !slices.Contains(inv.Skills, skill) {
			return ArenaEntry{}, false
		}
	}
	slices.Sort(e.Skills)
	return e, e.valid()
}

// Freeze the earned catalogue version at publication. Later upgrades never
// silently change an offline defender or invalidate a pending challenge.
func (p *Player) verifiedEntry() (ArenaEntry, bool) {
	a := p.Arena
	if a == nil || a.Pick == nil || a.Training < 0 || a.Training > p.Ledger.Training || p.Ledger.Training > maxTraining {
		return ArenaEntry{}, false
	}
	return inventory(p.Farm.ID, a.Training).resolve(a.Pick, a.Entry.Tactic)
}

// The standard decoder accepts null as zero, and merges duplicate keys.
// Reject ambiguous commands before computing their idempotency receipt.
func strictArenaJSON(raw []byte) bool {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	var req request
	if dec.Decode(&req) != nil {
		return false
	}
	dec = json.NewDecoder(bytes.NewReader(raw))
	var value func() bool
	value = func() bool {
		tok, err := dec.Token()
		if err != nil || tok == nil {
			return false
		}
		if tok != json.Delim('{') && tok != json.Delim('[') {
			return true
		}
		seen := map[string]bool{}
		for dec.More() {
			if tok == json.Delim('{') {
				key, err := dec.Token()
				name, ok := key.(string)
				name = strings.ToLower(name)
				if err != nil || !ok || seen[name] {
					return false
				}
				seen[name] = true
			}
			if !value() {
				return false
			}
		}
		_, err = dec.Token()
		return err == nil
	}
	return value()
}
