// dates_test.go — tests for the week-snapping helpers in dates.go and the
// range validation in capacity.go:parseRange. Pure functions, no DB needed.
// Run with: docker compose build api && docker compose run --rm api go test ./...
package main

import "testing"

func TestSnapToWeek(t *testing.T) {
	// Table-driven test: Go's equivalent of Jest's it.each.
	cases := []struct {
		name              string
		from, to          string
		wantFrom, wantTo  string
		wantNumberOfWeeks int
	}{
		{"already whole weeks", "2025-12-29", "2026-01-04", "2025-12-29", "2026-01-04", 1},
		{"default grid range", "2025-12-29", "2026-01-16", "2025-12-29", "2026-01-18", 3},
		{"midweek across new year", "2025-12-31", "2026-01-02", "2025-12-29", "2026-01-04", 1},
		{"from on a Sunday goes back 6 days", "2026-01-11", "2026-01-11", "2026-01-05", "2026-01-11", 1},
		{"to on a Monday goes forward 6 days", "2026-01-12", "2026-01-12", "2026-01-12", "2026-01-18", 1},
	}

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			from, _ := parseDate(c.from)
			to, _ := parseDate(c.to)

			gotFrom, gotTo := snapToWeek(from, to)

			if formatDate(gotFrom) != c.wantFrom || formatDate(gotTo) != c.wantTo {
				t.Errorf("snapToWeek(%s, %s) = %s..%s, want %s..%s",
					c.from, c.to, formatDate(gotFrom), formatDate(gotTo), c.wantFrom, c.wantTo)
			}
			if weeks := weekStarts(gotFrom, gotTo); len(weeks) != c.wantNumberOfWeeks {
				t.Errorf("weekStarts gave %d weeks %v, want %d", len(weeks), weeks, c.wantNumberOfWeeks)
			}
		})
	}
}

func TestParseRangeRejectsBadInput(t *testing.T) {
	cases := []struct{ name, from, to string }{
		{"missing from", "", "2026-01-01"},
		{"not a date", "2026-13-01", "2026-01-10"},
		{"from after to", "2026-02-01", "2026-01-01"},
		{"longer than two years", "2025-01-01", "2027-06-01"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if _, _, err := parseRange(c.from, c.to); err == nil {
				t.Errorf("parseRange(%q, %q) should fail", c.from, c.to)
			}
		})
	}
}
