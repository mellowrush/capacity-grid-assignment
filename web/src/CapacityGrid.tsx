// CapacityGrid.tsx — renders people down the side, weeks across the top, one
// "allocated / capacity" cell per person-week. Over-allocation is shown with
// colour AND text ("+5 over"), never colour alone. Data comes from useCapacity.
import type { PersonCapacity } from './api'
import { allocationStatus, formatHours } from './allocation'
import { CapacityInput } from './CapacityInput'
import { formatWeekLabel } from './dates'
import { useCapacity } from './useCapacity'

type Props = {
  from: string
  to: string
}

export function CapacityGrid({ from, to }: Props) {
  const { state, reload, updatePerson } = useCapacity(from, to)

  if (state.status === 'loading') {
    return (
      <p className="status" role="status">
        Loading capacity…
      </p>
    )
  }

  if (state.status === 'error') {
    return (
      <div className="status status-error" role="alert">
        <p>Couldn’t load capacity: {state.message}</p>
        <button type="button" onClick={reload}>
          Retry
        </button>
      </div>
    )
  }

  const { weeks, people } = state.data
  if (people.length === 0) {
    return <p className="status">No people to show.</p>
  }

  return (
    <>
      {/* The API widens the range to whole Mon–Sun weeks; say what we actually show. */}
      <p className="range">
        Showing {weeks.length} {weeks.length === 1 ? 'week' : 'weeks'}: Mon{' '}
        {formatWeekLabel(state.data.from)} – Sun {formatWeekLabel(state.data.to)}
      </p>
      <div className="grid-scroll">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Weekly hours</th>
              {weeks.map((week) => (
                <th scope="col" key={week}>
                  Week of {formatWeekLabel(week)}
                </th>
              ))}
            </tr>
            <OverSummaryRow weeks={weeks} people={people} />
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id}>
                <th scope="row">{person.name}</th>
                <td>
                  <CapacityInput
                    name={person.name}
                    weeklyHours={person.weeklyHours}
                    onSave={(hours) => updatePerson(person.id, hours)}
                  />
                </td>
                {person.allocated.map((hours, index) => (
                  <HoursCell key={weeks[index]} allocated={hours} capacity={person.weeklyHours} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

// OverSummaryRow counts over-allocated people per week, so a manager with
// hundreds of rows can see which weeks need attention without scrolling.
function OverSummaryRow({ weeks, people }: { weeks: string[]; people: PersonCapacity[] }) {
  return (
    <tr className="summary">
      <th scope="row" colSpan={2}>
        Over-allocated
      </th>
      {weeks.map((week, index) => {
        const overCount = people.filter(
          (person) => allocationStatus(person.allocated[index], person.weeklyHours) === 'over',
        ).length
        return (
          <td key={week} className={overCount > 0 ? 'over' : 'under'}>
            {overCount} {overCount === 1 ? 'person' : 'people'}
          </td>
        )
      })}
    </tr>
  )
}

function HoursCell({ allocated, capacity }: { allocated: number; capacity: number }) {
  const status = allocationStatus(allocated, capacity)
  const overBy = allocated - capacity

  return (
    <td className={`cell ${status}`}>
      {formatHours(allocated)} / {formatHours(capacity)}
      {status === 'over' && <span className="over-by"> +{formatHours(overBy)} over</span>}
      {status === 'full' && <span className="visually-hidden"> (full)</span>}
    </td>
  )
}
