// people.go — PATCH /api/people/{id} with body { "weeklyHours": 32.5 }
//
// Updates one person's weekly capacity and returns the updated person, so the
// grid can patch that row in place (allocations don't change, so no refetch).
// Called by web/src/api.ts:updatePerson. Flow:
// handleUpdatePerson → parseUpdate → updateWeeklyHours → writeJSON.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"strconv"

	"github.com/jackc/pgx/v5"
)

// Note: people has no effective dates, so this rewrites capacity for past
// weeks too. Known limitation, logged in the worklog.
const updateWeeklyHoursSQL = `
UPDATE people
SET weekly_hours = $2
WHERE id = $1
RETURNING id, name, weekly_hours::float8
`

const maxWeeklyHours = 168 // hours in a week

type updatePersonRequest struct {
	// A pointer so we can tell "field missing" (nil) from "set to 0".
	WeeklyHours *float64 `json:"weeklyHours"`
}

type personResponse struct {
	ID          int     `json:"id"`
	Name        string  `json:"name"`
	WeeklyHours float64 `json:"weeklyHours"`
}

// errPersonNotFound lets the handler map "no such id" to a 404.
var errPersonNotFound = errors.New("person not found")

func (s *server) handleUpdatePerson(w http.ResponseWriter, r *http.Request) {
	// Cap the body size: a PATCH this small never needs more than 1 KB.
	r.Body = http.MaxBytesReader(w, r.Body, 1024)

	id, hours, err := parseUpdate(r.PathValue("id"), r.Body)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	person, err := s.updateWeeklyHours(r.Context(), id, hours)
	if errors.Is(err, errPersonNotFound) {
		writeError(w, http.StatusNotFound, fmt.Sprintf("person %d not found", id))
		return
	}
	if err != nil {
		log.Printf("update person %d: %v", id, err)
		writeError(w, http.StatusInternalServerError, "could not save weekly hours")
		return
	}

	writeJSON(w, http.StatusOK, person)
}

// parseUpdate validates the path id and the JSON body.
// Returned errors are shown to the user, so keep them plain.
func parseUpdate(rawID string, body io.Reader) (int, float64, error) {
	// 32-bit because people.id is a Postgres int; a bigger number can't exist.
	id64, err := strconv.ParseInt(rawID, 10, 32)
	if err != nil {
		return 0, 0, fmt.Errorf("id must be an integer, got %q", rawID)
	}

	var req updatePersonRequest
	decoder := json.NewDecoder(body)
	decoder.DisallowUnknownFields() // catch typos like "weekly_hours"
	if err := decoder.Decode(&req); err != nil {
		return 0, 0, errors.New(`body must be JSON like {"weeklyHours": 32}`)
	}
	if req.WeeklyHours == nil {
		return 0, 0, errors.New("weeklyHours is required")
	}

	hours := *req.WeeklyHours
	if hours < 0 || hours > maxWeeklyHours {
		return 0, 0, fmt.Errorf("weeklyHours must be between 0 and %d", maxWeeklyHours)
	}
	// Quarter-hour steps: hours × 4 must be a whole number (37.5 ok, 33.3 not).
	if hours*4 != math.Trunc(hours*4) {
		return 0, 0, errors.New("weeklyHours must be in steps of 0.25")
	}
	return int(id64), hours, nil
}

// updateWeeklyHours writes the new capacity and returns the saved row.
func (s *server) updateWeeklyHours(ctx context.Context, id int, hours float64) (personResponse, error) {
	var p personResponse
	err := s.db.QueryRow(ctx, updateWeeklyHoursSQL, id, hours).Scan(&p.ID, &p.Name, &p.WeeklyHours)
	if errors.Is(err, pgx.ErrNoRows) {
		return personResponse{}, errPersonNotFound
	}
	if err != nil {
		return personResponse{}, fmt.Errorf("update weekly hours: %w", err)
	}
	return p, nil
}
