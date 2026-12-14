// capacity.go — GET /api/capacity?from=YYYY-MM-DD&to=YYYY-MM-DD
//
// Returns allocated hours per person per ISO week, alongside each person's
// weekly capacity. Consumed by web/src/useCapacity.ts. Flow:
// handleCapacity → parseRange → queryCapacity → writeJSON.
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net/http"
	"time"
)

// capacitySQL does all the maths in the database, in numeric.
// $1 = Monday of the first week, $2 = Sunday of the last week.
const capacitySQL = `
WITH
-- 1. weeks in range: one row per Monday
weeks AS (
  SELECT generate_series($1::date, $2::date, interval '7 days')::date AS week_start
),
-- 2. merge split rows: each allocation is stored as several rows whose
--    hours_per_day add up to the real rate, so SUM them (never DISTINCT).
--    Filter to the range first so we only expand what we show.
allocations AS (
  SELECT person_id,
         greatest(start_date, $1::date) AS start_date,
         least(end_date, $2::date)      AS end_date,
         sum(hours_per_day)             AS hours_per_day
  FROM assignments
  WHERE start_date <= $2::date AND end_date >= $1::date
  GROUP BY person_id, project_id, start_date, end_date
),
-- 3. weekdays only: expand each allocation to one row per day, keep Mon–Fri,
--    and bucket each day into its own ISO week (handles Fri → Mon ranges).
weekly AS (
  SELECT a.person_id,
         date_trunc('week', d)::date AS week_start,
         sum(a.hours_per_day)        AS hours
  FROM allocations a,
       generate_series(a.start_date, a.end_date, interval '1 day') AS d
  WHERE extract(isodow FROM d) <= 5
  GROUP BY a.person_id, week_start
)
-- 4. people × weeks: every person appears in every week, 0 when unallocated.
SELECT p.id,
       p.name,
       p.weekly_hours::float8,
       array_agg(coalesce(w.hours, 0)::float8 ORDER BY wk.week_start) AS allocated
FROM people p
CROSS JOIN weeks wk
LEFT JOIN weekly w ON w.person_id = p.id AND w.week_start = wk.week_start
GROUP BY p.id
ORDER BY p.name, p.id
`

// maxRangeYears keeps one response bounded (people × weeks cells).
const maxRangeYears = 2

type capacityResponse struct {
	From   string           `json:"from"`  // Monday of the first week
	To     string           `json:"to"`    // Sunday of the last week
	Weeks  []string         `json:"weeks"` // Monday of each week, in order
	People []personCapacity `json:"people"`
}

type personCapacity struct {
	ID          int       `json:"id"`
	Name        string    `json:"name"`
	WeeklyHours float64   `json:"weeklyHours"`
	Allocated   []float64 `json:"allocated"` // same order and length as Weeks
}

func (s *server) handleCapacity(w http.ResponseWriter, r *http.Request) {
	from, to, err := parseRange(r.URL.Query().Get("from"), r.URL.Query().Get("to"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	people, err := s.queryCapacity(r.Context(), from, to)
	if err != nil {
		log.Printf("capacity %s..%s: %v", formatDate(from), formatDate(to), err)
		writeError(w, http.StatusInternalServerError, "could not load capacity")
		return
	}

	writeJSON(w, http.StatusOK, capacityResponse{
		From:   formatDate(from),
		To:     formatDate(to),
		Weeks:  weekStarts(from, to),
		People: people,
	})
}

// parseRange validates the query params and snaps them to whole weeks.
// Errors are written for the client to read, so keep them plain.
func parseRange(rawFrom, rawTo string) (time.Time, time.Time, error) {
	if rawFrom == "" || rawTo == "" {
		return time.Time{}, time.Time{}, errors.New("from and to are required (YYYY-MM-DD)")
	}
	from, err := parseDate(rawFrom)
	if err != nil {
		return time.Time{}, time.Time{}, fmt.Errorf("from is not a valid date (YYYY-MM-DD): %q", rawFrom)
	}
	to, err := parseDate(rawTo)
	if err != nil {
		return time.Time{}, time.Time{}, fmt.Errorf("to is not a valid date (YYYY-MM-DD): %q", rawTo)
	}
	if from.After(to) {
		return time.Time{}, time.Time{}, errors.New("from must be on or before to")
	}
	if to.After(from.AddDate(maxRangeYears, 0, 0)) {
		return time.Time{}, time.Time{}, fmt.Errorf("range is longer than %d years", maxRangeYears)
	}
	monday, sunday := snapToWeek(from, to)
	return monday, sunday, nil
}

// queryCapacity runs capacitySQL and scans one row per person.
func (s *server) queryCapacity(ctx context.Context, from, to time.Time) ([]personCapacity, error) {
	rows, err := s.db.Query(ctx, capacitySQL, from, to)
	if err != nil {
		return nil, fmt.Errorf("query capacity: %w", err)
	}
	defer rows.Close()

	// Start with an empty slice (not nil) so JSON says [] rather than null.
	people := []personCapacity{}
	for rows.Next() {
		var p personCapacity
		if err := rows.Scan(&p.ID, &p.Name, &p.WeeklyHours, &p.Allocated); err != nil {
			return nil, fmt.Errorf("scan capacity row: %w", err)
		}
		people = append(people, p)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read capacity rows: %w", err)
	}
	return people, nil
}
