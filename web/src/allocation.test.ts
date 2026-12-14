// allocation.test.ts — the over/full/under rule drives every cell's colour and
// the per-week "over-allocated" count, so pin its edges.
import { expect, test } from 'vitest'
import { allocationStatus } from './allocation'

test.each([
  { allocated: 45, capacity: 40, expected: 'over' }, // Dee, week of 5 Jan
  { allocated: 40, capacity: 40, expected: 'full' }, // exactly full is not over
  { allocated: 30, capacity: 40, expected: 'under' },
  { allocated: 20, capacity: 0, expected: 'over' }, // Eli: zero capacity, no divide-by-zero
  { allocated: 0, capacity: 0, expected: 'under' }, // nothing to plan
  { allocated: 40.25, capacity: 40, expected: 'over' }, // quarter hours count
])('$allocated / $capacity is $expected', ({ allocated, capacity, expected }) => {
  expect(allocationStatus(allocated, capacity)).toBe(expected)
})
