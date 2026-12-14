// allocation.ts — the over/full/under rule for one person-week, in one place
// so the grid, the per-week summary and the tests all agree.

export type AllocationStatus = 'over' | 'full' | 'under'

// Over means strictly more than capacity: 40 of 40 is "full", not over.
// Capacity 0 with anything allocated is over (no division, so no divide-by-zero).
// 0 of 0 counts as "under": nothing to plan, so it stays muted, not "full".
export function allocationStatus(allocated: number, capacity: number): AllocationStatus {
  if (allocated > capacity) return 'over'
  if (allocated === capacity && capacity > 0) return 'full'
  return 'under'
}

// formatHours shows at most two decimals and drops trailing zeros: 37.5, 40, 0.25.
export function formatHours(hours: number): string {
  return String(Math.round(hours * 100) / 100)
}
