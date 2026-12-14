// dates.test.ts — the date helpers must give the same answer in every browser
// timezone, especially around the New Year where ISO weeks cross years.
import { afterEach, describe, expect, test, vi } from 'vitest'
import { addWeeks, formatWeekLabel, isValidDate, mondayOf } from './dates'

afterEach(() => {
  vi.unstubAllEnvs()
})

// Etc/GMT-2 is UTC+2 (the sign is inverted in these names). The extremes
// catch any accidental use of local time, which would shift dates by a day.
// offset = what getTimezoneOffset() should return, to prove the TZ really changed.
describe.each([
  { tz: 'UTC', offset: 0 },
  { tz: 'Etc/GMT-2', offset: -120 },
  { tz: 'Pacific/Kiritimati', offset: -840 },
  { tz: 'Pacific/Honolulu', offset: 600 },
])('in $tz', ({ tz, offset }) => {
  test('the timezone is really applied', () => {
    vi.stubEnv('TZ', tz)
    expect(new Date('2026-01-01T00:00:00Z').getTimezoneOffset()).toBe(offset)
  })

  test('mondayOf snaps back across the year boundary', () => {
    vi.stubEnv('TZ', tz)
    expect(mondayOf('2026-01-01')).toBe('2025-12-29') // Thursday → Monday of ISO week 1 2026
    expect(mondayOf('2026-01-04')).toBe('2025-12-29') // Sunday stays in the same week
    expect(mondayOf('2026-01-05')).toBe('2026-01-05') // Monday is its own week start
  })

  test('addWeeks crosses years in both directions', () => {
    vi.stubEnv('TZ', tz)
    expect(addWeeks('2025-12-29', 1)).toBe('2026-01-05')
    expect(addWeeks('2026-01-05', -1)).toBe('2025-12-29')
    expect(addWeeks('2026-03-23', 1)).toBe('2026-03-30') // EU DST change on 29 Mar
  })

  test('formatWeekLabel shows the same calendar day', () => {
    vi.stubEnv('TZ', tz)
    expect(formatWeekLabel('2025-12-29')).toBe('29 Dec 2025')
  })
})

test('isValidDate rejects malformed and impossible dates', () => {
  expect(isValidDate('2026-01-05')).toBe(true)
  expect(isValidDate('2026-02-30')).toBe(false)
  expect(isValidDate('2026-1-5')).toBe(false)
  expect(isValidDate('')).toBe(false)
})
