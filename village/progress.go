package main

import "slices"

// Only permanent achievements are merged. Never restore currency, drops or combat state from a retry.
type Progress struct {
	BestLove       int      `json:"bestLove,omitempty"`
	Service        []int    `json:"service,omitempty"`
	LegacyXP       int      `json:"legacyXP,omitempty"`
	Generation     int      `json:"generation,omitempty"`
	Path           int      `json:"path,omitempty"`
	Nursery        int      `json:"nursery,omitempty"`
	Pasture        int      `json:"pasture,omitempty"`
	IncubatorLevel int      `json:"incubatorLevel,omitempty"`
	Level          int      `json:"level"`
	XP             int      `json:"xp"`
	NestLevel      int      `json:"nestLevel"`
	BestWave       int      `json:"bestWave"`
	Bosses         int      `json:"bosses"`
	Hatched        int      `json:"hatched"`
	Discovered     []string `json:"discovered"`
}

func (p Progress) valid() bool {
	if p.BestLove < 0 || p.BestLove > 100 || (p.BestLove > 0 && p.Level < 3) || (p.Service != nil && len(p.Service) != 8) {
		return false
	}
	for _, xp := range p.Service {
		if xp < 0 || xp > 65 || (xp > 0 && p.Level < 8) {
			return false
		}
	}
	if p.LegacyXP < 0 || p.LegacyXP > 9007199254740991 || p.Generation < 0 || p.Generation > p.LegacyXP/900 || p.Path < 0 || p.Path > 3 ||
		(p.Level != 30 && p.LegacyXP != 0) || (p.Generation == 0) != (p.Path == 0) || (p.Generation > 0 && p.BestWave < 30) {
		return false
	}
	if p.Level < 1 || p.Level > 30 || (p.Level == 30 && p.XP != 0) || p.XP < 0 || p.XP >= 50+(p.Level-1)*15 || p.NestLevel < 1 || p.NestLevel > 7 || p.IncubatorLevel < 0 || p.IncubatorLevel > 4 {
		return false
	}
	if p.Nursery < 0 || p.Nursery > 3 || p.Pasture < 0 || p.Pasture > 3 ||
		p.Level < [4]int{0, 6, 14, 22}[p.Nursery] || p.Level < [4]int{0, 10, 18, 26}[p.Pasture] {
		return false
	}
	for _, v := range []int{p.BestWave, p.Bosses, p.Hatched} {
		if v < 0 || v > 9007199254740991 {
			return false
		}
	}
	// These counters are monotonic, but they also have basic causal bounds. Rejecting
	// impossible snapshots keeps a forged preview from becoming public progress.
	if p.Bosses > p.BestWave {
		return false
	}
	seen := map[string]bool{}
	for _, breed := range p.Discovered {
		switch breed {
		case "common", "gold", "diamond", "rainbow":
		default:
			return false
		}
		if seen[breed] {
			return false
		}
		seen[breed] = true
	}
	return seen["common"]
}
func (p *Player) merge(q Progress) bool {
	// Use a fresh slice: the previous persisted snapshot must survive a failed write.
	service := make([]int, 8)
	copy(service, q.Service)
	q.Service = service
	q.IncubatorLevel = max(1, q.IncubatorLevel) // Older clients omit this field.
	if p.Progress == nil {
		p.Progress = &q
		return true
	}
	prev := *p.Progress
	q.BestLove = max(prev.BestLove, q.BestLove)
	for i, xp := range prev.Service {
		if i < len(q.Service) {
			q.Service[i] = max(q.Service[i], xp)
		}
	}
	q.LegacyXP = max(prev.LegacyXP, q.LegacyXP)
	if prev.Generation >= q.Generation {
		q.Generation, q.Path = prev.Generation, prev.Path
	}
	if prev.Level > q.Level || (prev.Level == q.Level && prev.XP > q.XP) {
		q.Level = prev.Level
		q.XP = prev.XP
	}
	q.IncubatorLevel = max(q.IncubatorLevel, prev.IncubatorLevel)
	q.NestLevel = max(q.NestLevel, prev.NestLevel)
	q.Nursery = max(q.Nursery, prev.Nursery)
	q.Pasture = max(q.Pasture, prev.Pasture)
	q.BestWave = max(q.BestWave, prev.BestWave)
	q.Hatched = max(q.Hatched, prev.Hatched)
	q.Bosses = max(q.Bosses, prev.Bosses)
	breeds := slices.Clone(prev.Discovered)
	for _, breed := range q.Discovered {
		if !slices.Contains(breeds, breed) {
			breeds = append(breeds, breed)
		}
	}
	q.Discovered = breeds
	if prev.BestLove == q.BestLove && slices.Equal(prev.Service, q.Service) && prev.LegacyXP == q.LegacyXP && prev.Generation == q.Generation && prev.Nursery == q.Nursery && prev.Pasture == q.Pasture && prev.Level == q.Level && prev.XP == q.XP && prev.NestLevel == q.NestLevel && prev.IncubatorLevel == q.IncubatorLevel && prev.BestWave == q.BestWave && prev.Hatched == q.Hatched && prev.Bosses == q.Bosses && len(prev.Discovered) == len(q.Discovered) {
		return false
	}
	p.Progress = &q
	return true
}

// Public rank is derived from the merged achievements, not a client-supplied score.
func (p Progress) prosperity() int {
	if p.Level < 5 {
		return 0
	}
	highest := 0
	for _, v := range p.Service {
		highest = max(highest, v)
	}
	buildings := 2*(p.Level+p.NestLevel+max(1, p.IncubatorLevel)-3) + 4*(p.Nursery+p.Pasture)
	return min(100, buildings+p.BestLove/10+min(10, highest/5))
}
