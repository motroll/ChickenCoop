package main

// Matches Manor.watchPlan: first lamp sets the sweep origin and first scarecrow
// moves either sentry closer to its objective. Missing layouts keep the classic route.
func (p *Postcard) watchPlan() int {
	if p == nil || len(p.Decor) != 27 {
		return 0
	}
	lamp, decoy := -1, 0
	for i := 0; i < 9; i++ {
		switch (p.Decor[3*i+2] - 1) % 12 {
		case 8:
			if lamp < 0 {
				lamp = i
			}
		case 10:
			if decoy == 0 {
				if i <= 2 || i == 6 || i == 7 {
					decoy = 2
				} else {
					decoy = 4
				}
			}
		}
	}
	if lamp >= 6 {
		return decoy + 1
	}
	return decoy
}

// Protocol v2, mirrored by Sneak.ts. Never accept a client-supplied win flag.
var steps = [][2]int{{11, 0}, {10, 4}, {8, 8}, {4, 10}, {0, 11}, {-4, 10}, {-8, 8}, {-10, 4}, {-11, 0}, {-10, -4}, {-8, -8}, {-4, -10}, {0, -11}, {4, -10}, {8, -8}, {10, -4}, {0, 0}}

func swing(t, half int) int   { d := t%(2*half) - half; return half - 2*max(d, -d) }
func inside(x, y, r int) bool { return x*x+y*y <= r*r }

// An empty outcome rejects an incomplete / invalid replay without charging either yard.
func replaySneak(y *Yard, trail string) string {
	if trail == "!" {
		return "中途撤退"
	}
	if len(trail) > 300 || len(y.ID) == 0 {
		return ""
	}
	phase := (int(y.ID[len(y.ID)-1])*13 + y.Revision%96) % 96
	radius, nose, spread, gain := 84, 74, 106, 7
	if y.Trap {
		radius, nose, spread, gain = 98, 88, 138, 9
	}
	guardX, dogX, side := -240, 235, 1
	if y.Watch&1 != 0 {
		side = -1
	}
	if y.Watch>>1 == 1 {
		guardX = -282
	}
	if y.Watch>>1 == 2 {
		dogX = 277
	}
	x, h, alert, carrying := -478, 0, 0, false
	for i, c := range trail {
		if c < 'a' || c > 'q' {
			return ""
		}
		d := steps[c-'a']
		x = max(-520, min(520, x+d[0]))
		h = max(-208, min(208, h+d[1]))
		t := phase + i + 1
		depth := 226 - side*h
		offset := x*452 - swing(t+8, 56)*4*depth
		assisted := y.Aid != nil && inside(x-108, h-swing(t+13, 40)*3, 56)
		if assisted || inside(x-guardX, h-swing(t, 48)*3, radius) || inside(x-dogX, h-swing(t+21, 36)*4, nose) || max(offset, -offset) <= spread*depth {
			alert += gain
		} else {
			alert = max(0, alert-3)
		}
		carrying = carrying || inside(x-455, h, 48)
		outcome := ""
		switch {
		case alert >= 100:
			outcome = "触发警报"
		case carrying && inside(x+478, h, 54):
			outcome = "成功撤离"
		case i+1 == 300:
			outcome = "潜入超时"
		}
		if outcome != "" {
			if i+1 != len(trail) {
				return ""
			}
			return outcome
		}
	}
	return ""
}
