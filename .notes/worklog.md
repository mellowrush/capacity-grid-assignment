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
