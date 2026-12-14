# Worklog

Running notes on how this got built — decisions, assumptions, dead ends, and anything
left unfinished. Append as you go; a line or two per entry is right.

---

## Data findings (2026-12-14, verified with read-only psql against the seed)

- [data] Each allocation is stored as 15 rows that differ only in `hours_per_day` (0.125–1.0); summed they give 2/4/5/6/8 h/day — so we SUM every row, never DISTINCT. (126,195 rows = 8,413 (person, project, start, end) groups × 15, every group exactly 15.)
- [data] Assignment ranges include weekend days (3,111 allocations start or end on Sat/Sun) — decided only Mon–Fri count as working days. (Over-allocated person-weeks: 1,626 weekdays-only vs 4,779 counting weekends.)
- [data] 5,330 allocations cross a week boundary (e.g. Bo Lindqvist Fri 9 Jan → Mon 12 Jan) — expand per day, then bucket each day into its own week.
- [data] Over-allocated means allocated > capacity; exactly equal is "full", not over (Ana 40/40 wk 29 Dec, Dee 40/40 wk 12 Jan).
- [data] `weekly_hours` = 0 for Eli Nakamura (only such person) — never divide by capacity; any allocation > 0 is over.
- [data] Weeks are ISO, Monday start, bucketed with `date_trunc('week', …)`. `extract(year)` would put 2025-12-29 in 2025, but it's ISO week 1 of 2026.
- [data] Every person must appear in every week even with 0h → people × weeks, LEFT JOIN allocations.
- [data] Overlapping allocations stack (Dee Okafor: 6 h/day Mon–Fri + 5 h/day Wed–Fri on another project = 45h wk 5 Jan). The 5 h/day one is the only allocation in the seed with that rate.
- [data] No holidays modelled — 1 Jan 2026 counts as a working day (Ana's 40h wk 29 Dec includes it). Assumed out of scope.
- [data] Seed spans 2025-06-02 → 2027-01-03; 500 people, 12 projects; no zero/negative hours, no end < start, no duplicate names. 160 names are non-ASCII (Ö, Þ, Ø) — name sort order depends on DB collation.
- [data] Known-good numbers for 2025-12-29 → 2026-01-16 (weekdays only) match CLAUDE.local.md §3 exactly: Ana 40/0/30, Bo 0/32/8, Cem 0/4/12, Dee 0/45/40, Eli 0/20/0. (Ad-hoc generate_series query in psql.)

## Spec gaps decided (before coding)

- [api] Sort people by name then id, using the DB's default collation (en_US.utf8, so Ö/Þ sort after Z) — predictable and no extra code; id breaks ties.
- [web] Date inputs keep what the user picked; a caption shows the whole-week range the API actually returned (snapped Mon→Sun) — rewriting the inputs under the user is surprising, hiding the snap is dishonest.
- [web] ←/→ shift the window by exactly one week, keeping its length.
- [api] No pagination: one response for the whole range, capped at 2 years (~105 weeks); 500 people × 105 weeks ≈ 52k numbers, column-oriented JSON keeps it small. Pagination/virtualisation deferred for thousands of people.
- [api] weeklyHours accepts 0–168 in steps of 0.25 (e.g. 37.5, 32.25); anything else → 400.
- [data] Holidays not modelled: no location/calendar data, and the team looks multinational, so a single holiday calendar would be wrong for someone. Deferred; 1 Jan counts as a working day.

## API
- [api] Capacity SQL merges the 15 split rows into one row per allocation *before* expanding to days, and clips allocations to the range first — 15× fewer rows to expand, DB only touches what's shown. (Full seed range, 83 weeks × 500 people: ~195 ms locally.)
- [api] Response is column-oriented (`weeks[]` + `allocated[]` per person, same order) — small payload, grid indexes by position. Hours sent as JSON numbers (numeric cast to float8 only at output).
- [api] Checked GET /api/capacity?from=2025-12-29&to=2026-01-16 → snapped to 2025-12-29..2026-01-18, Ana 40/0/30, Bo 0/32/8, Cem 0/4/12, Dee 0/45/40, Eli 0/20/0 — matches. Missing/invalid date, from>to, >2y → 400 with {"error"}. Single day 2026-01-01 → that one week.
- [data] Seed also has non-Latin names (e.g. 김민준) which sort last under en_US.utf8 — fine, noted.
- [api] Go tests (dates_test.go): snapToWeek incl. New Year and Sunday/Monday edges, weekStarts count, parseRange rejects missing/invalid/reversed/>2y. (go vet + go test ./... pass in the api image.)
- [api] PATCH /api/people/{id} returns the updated person {id,name,weeklyHours} — the grid patches that row; allocations are untouched by this edit so no refetch is needed.
- [api] Validation: id must fit a 32-bit int (people.id is int), body strict JSON (unknown fields rejected to catch `weekly_hours` typos), weeklyHours required, 0–168, 0.25 steps; 404 for unknown id; body capped at 1 KB. (Checked: 22.5 → 200 and visible in /capacity, then reverted to 20; -5/169/33.3/"40"/{}/typo/non-JSON/abc/huge id → 400; 99999 → 404.)
- [api] Known limitation: people has no effective-dated capacity, so changing weekly hours rewrites past weeks too. Real fix = a capacity history table (person_id, from_date, hours). Deferred; schema is fixed input.

## Web
- [web] Over/full/under rule lives in one function (allocation.ts:allocationStatus): over = allocated > capacity, full = equal and capacity > 0, 0/0 = under (muted, nothing to plan). Over is red AND text "+N over"; full has screen-reader text, never colour alone.
- [web] Added an "Over-allocated: N people" row per week at the top of the grid — with 500 rows you can't scan for red; this answers "which week needs attention" first. Not in the spec.
- [web] useCapacity aborts the previous request when the range changes, so a slow old response can't overwrite a newer one.
- [web] Verified by rendering CapacityGrid in jsdom against the live API response (Chrome extension unavailable): Ana 40/40 (full), Dee 45/40 +5 over, Eli 20/0 +20 over, 502 rows (2 header + 500 people). Summary: 39 people over wk 29 Dec, 15 wk 5 Jan, 0 wk 12 Jan.
- [process] Dev env hiccups: web container died on a transient npm DNS error; port 3000 is held by an unrelated local stack, so dev-checked on a one-off web container on :3001; our db/api containers stopped once mid-session for an unknown reason and were restarted.
- [web] Range lives in App.tsx and in the URL via history.replaceState — refresh/shared link keep it; replaceState rather than pushState so arrow clicks don't flood browser history (back-button navigation through ranges deferred). Broken/hand-edited URL falls back to the default range instead of erroring.
- [web] Moving From past To (or To before From) drags the other end along, instead of an invalid-range error state.
- [web] Verified in jsdom against live API: 5 Jan → Prev → 29 Dec → Prev → 22 Dec 2025 (fetches and ?from=&to= follow), caption shows the snapped Mon–Sun weeks; From = 2026-02-01 (a Sunday) → week of 26 Jan.
- [web] After a save: patch that one person's weeklyHours in local state from the PATCH response — capacity changes, allocations don't, so refetching the range would only re-send identical allocation numbers. Not optimistic: nothing on screen changes until the server confirms, so the grid never shows a capacity the DB doesn't have.
- [web] Failed save: grid keeps the old capacity, row shows "Not saved: <server message>", typed value stays and the button becomes Retry; Escape/Cancel drops the draft. Client-side validation mirrors the API (0–168, 0.25 steps) so typos don't cost a round trip; server still decides.
- [web] Caught by the check: `<input type=number step=0.25>` let the browser's native validation block submit, so our inline message never appeared for 33.3 — added `noValidate` so the same inline error UI is used for client and server failures.
- [web] Checked (jsdom + live API): Dee 45/40 over → save 48 shows "Saving…" then 45/48 not over; `docker compose stop api` → save 50 → "Not saved: Could not reach the server…", grid still 45/48, Retry shown; start api → Retry → 45/50; reverted to 40. Via the Vite proxy (the browser path) a downed API is a bare 502 → "The server had a problem. Try again in a moment." 33.3/-5/""/200 → inline message, 0 PATCH requests.
- [web] Known gap: if a save finishes while a new range is loading, a load that started before the save committed could briefly show the old capacity for that person. Rare; fix would be to re-apply confirmed saves to incoming data. Deferred.
- [web] Vitest (26 tests): dates.ts across the New Year in UTC, UTC+2, UTC+14, UTC−10 (each asserts the TZ really applied); over/full/under edges incl. 0 capacity; grid save success (row patched, no second GET) and failure (old value stays, server message shown, typed value kept, Retry), plus client validation sending no PATCH. (`npm test` + `tsc --noEmit` pass.)
- [web] Mutation check: swapping getUTCDay→getDay and `>`→`>=` makes 3 tests fail, so the tests guard the two rules they're for.
- [web] Used vi.stubEnv('TZ') instead of process.env so no @types/node dependency is needed.

## Final verification
- [process] `docker compose down -v` + rebuild (equivalent of `make reset`, db+api only): health 500 people; §3 numbers match on the fresh seed; `go test ./...` passes in the rebuilt api image; `npm test` 26/26 and `tsc --noEmit` clean.
- [process] Not done: a look in a real browser. Chrome automation was unavailable, and port 3000 was held by an unrelated local stack, so the UI was checked by rendering the real components in jsdom against the live API (see Web entries). Bogdan to do the by-eye pass on http://localhost:3000 before submitting.

## Deferred
- [api] Pagination (keyset on name,id) and row virtualisation for thousands of people; a GiST index on daterange(start_date, end_date) for the range filter (the current btree on (start_date, end_date) only helps the start_date side).
- [api] Effective-dated capacity (history table) so edits don't rewrite past weeks.
- [data] Holidays / per-person working days.
- [web] Back/forward browser history through ranges (replaceState only); re-applying confirmed saves to a range load that was in flight during the save.
