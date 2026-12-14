// RangeControls.tsx — ← previous week / next week → buttons and From/To date
// inputs. Pure UI: it reports a new range to App.tsx via onChange.
import { addWeeks, isValidDate } from './dates'

export type DateRange = { from: string; to: string }

type Props = {
  range: DateRange
  onChange: (range: DateRange) => void
}

export function RangeControls({ range, onChange }: Props) {
  // Arrows slide the whole window by one week, keeping its length.
  const shift = (weeks: number) =>
    onChange({ from: addWeeks(range.from, weeks), to: addWeeks(range.to, weeks) })

  // <input type="date"> gives "YYYY-MM-DD" (or "" while half-typed), so no
  // Date objects or timezones are involved. If one end crosses the other,
  // drag the other end along instead of showing an error.
  const changeFrom = (from: string) => {
    if (!isValidDate(from)) return
    onChange({ from, to: from > range.to ? from : range.to })
  }
  const changeTo = (to: string) => {
    if (!isValidDate(to)) return
    onChange({ from: to < range.from ? to : range.from, to })
  }

  return (
    <div className="range-controls">
      <button type="button" onClick={() => shift(-1)}>
        ← Previous week
      </button>
      <label>
        From <input type="date" value={range.from} onChange={(e) => changeFrom(e.target.value)} />
      </label>
      <label>
        To <input type="date" value={range.to} onChange={(e) => changeTo(e.target.value)} />
      </label>
      <button type="button" onClick={() => shift(1)}>
        Next week →
      </button>
    </div>
  )
}
