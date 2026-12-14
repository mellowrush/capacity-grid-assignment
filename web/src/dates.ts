// dates.ts — pure helpers for YYYY-MM-DD date strings. All maths happens in
// UTC so the browser's timezone (e.g. UTC+2) can never shift a date by a day.
// Never use local `new Date(y, m, d)` + toISOString() for dates in this app.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000

// toUTC turns "2026-01-05" into a Date at 00:00 UTC on that day.
function toUTC(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}

// fromUTC turns a Date back into "YYYY-MM-DD", reading the UTC fields.
function fromUTC(date: Date): string {
  return date.toISOString().slice(0, 10)
}

// isValidDate rejects malformed strings and impossible dates like 2026-02-30.
export function isValidDate(date: string): boolean {
  if (!ISO_DATE.test(date)) return false
  const parsed = toUTC(date)
  return !Number.isNaN(parsed.getTime()) && fromUTC(parsed) === date
}

export function addDays(date: string, days: number): string {
  return fromUTC(new Date(toUTC(date).getTime() + days * DAY_MS))
}

export function addWeeks(date: string, weeks: number): string {
  return addDays(date, weeks * 7)
}

// mondayOf returns the Monday on or before the date (ISO weeks start Monday).
// getUTCDay() has Sunday = 0, so shift it to Monday = 0 … Sunday = 6.
export function mondayOf(date: string): string {
  const daysSinceMonday = (toUTC(date).getUTCDay() + 6) % 7
  return addDays(date, -daysSinceMonday)
}

// formatWeekLabel turns "2025-12-29" into "29 Dec 2025" for column headers.
export function formatWeekLabel(date: string): string {
  return toUTC(date).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
