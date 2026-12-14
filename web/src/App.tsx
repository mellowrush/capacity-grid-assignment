// App.tsx — owns the selected date range and keeps it in the URL
// (?from=&to=) so a refresh or a shared link shows the same weeks.
// RangeControls changes it; CapacityGrid renders it.
import { useEffect, useState } from 'react'
import { CapacityGrid } from './CapacityGrid'
import { RangeControls, type DateRange } from './RangeControls'
import { isValidDate } from './dates'

const DEFAULT_RANGE: DateRange = { from: '2025-12-29', to: '2026-01-16' }

// readRangeFromUrl falls back to the default when the URL is missing or broken,
// rather than showing an error for a hand-edited link.
function readRangeFromUrl(): DateRange {
  const params = new URLSearchParams(window.location.search)
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  if (isValidDate(from) && isValidDate(to) && from <= to) return { from, to }
  return DEFAULT_RANGE
}

export function App() {
  const [range, setRange] = useState<DateRange>(readRangeFromUrl)

  // replaceState (not pushState): refresh keeps the range, but every arrow
  // click doesn't add a browser-history entry.
  useEffect(() => {
    const params = new URLSearchParams({ from: range.from, to: range.to })
    window.history.replaceState(null, '', `?${params}`)
  }, [range])

  return (
    <main>
      <h1>Team capacity</h1>
      <RangeControls range={range} onChange={setRange} />
      <CapacityGrid from={range.from} to={range.to} />
    </main>
  )
}
