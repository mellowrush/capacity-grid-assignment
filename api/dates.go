// dates.go — pure date helpers for the capacity range: parsing YYYY-MM-DD and
// snapping a range to whole ISO weeks (Monday → Sunday). No DB access, so they
// are easy to unit-test. Called by capacity.go:parseRange.
package main

import "time"

// dateLayout is Go's way of saying "YYYY-MM-DD": layouts are written as the
// reference date 2006-01-02 rather than with tokens like YYYY.
const dateLayout = "2006-01-02"

// parseDate parses a YYYY-MM-DD string. time.Parse returns UTC when the layout
// has no zone, so there are no timezone surprises.
func parseDate(s string) (time.Time, error) {
	return time.Parse(dateLayout, s)
}

func formatDate(t time.Time) string {
	return t.Format(dateLayout)
}

// mondayOf returns the Monday on or before t (ISO weeks start on Monday).
// Go's Weekday has Sunday = 0, so shift it to make Monday = 0 … Sunday = 6.
func mondayOf(t time.Time) time.Time {
	daysSinceMonday := (int(t.Weekday()) + 6) % 7
	return t.AddDate(0, 0, -daysSinceMonday)
}

// snapToWeek widens [from, to] to whole weeks: from goes back to its Monday,
// to goes forward to its Sunday. Whole weeks mean capacity never needs prorating.
func snapToWeek(from, to time.Time) (time.Time, time.Time) {
	return mondayOf(from), mondayOf(to).AddDate(0, 0, 6)
}

// weekStarts lists the Monday of every week in a snapped range, in order.
// These are the column keys the grid renders.
func weekStarts(monday, sunday time.Time) []string {
	weeks := []string{}
	for d := monday; !d.After(sunday); d = d.AddDate(0, 0, 7) {
		weeks = append(weeks, formatDate(d))
	}
	return weeks
}
