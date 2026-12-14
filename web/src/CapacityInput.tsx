// CapacityInput.tsx — the editable "weekly hours" cell for one person.
// Keeps its own draft / saving / error state; the grid only changes once the
// server confirms (via onSave → useCapacity.updatePerson). Used by CapacityGrid.tsx.
import { useId, useState, type FormEvent } from 'react'
import { formatHours } from './allocation'

type Props = {
  name: string
  weeklyHours: number
  onSave: (weeklyHours: number) => Promise<void>
}

const MAX_WEEKLY_HOURS = 168

// validateHours mirrors the API's rules (api/people.go:parseUpdate) so obvious
// mistakes are caught without a round trip. The server still has the final say.
export function validateHours(draft: string): { hours: number } | { error: string } {
  if (draft.trim() === '') return { error: 'Enter a number of hours.' }
  const hours = Number(draft)
  if (!Number.isFinite(hours)) return { error: 'Enter a number of hours.' }
  if (hours < 0 || hours > MAX_WEEKLY_HOURS) {
    return { error: `Must be between 0 and ${MAX_WEEKLY_HOURS}.` }
  }
  if (!Number.isInteger(hours * 4)) return { error: 'Use steps of 0.25 (e.g. 37.5).' }
  return { hours }
}

export function CapacityInput({ name, weeklyHours, onSave }: Props) {
  const [draft, setDraft] = useState(formatHours(weeklyHours))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const errorId = useId()

  const isChanged = draft !== formatHours(weeklyHours)

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!isChanged || saving) return

    const result = validateHours(draft)
    if ('error' in result) {
      setError(result.error)
      return
    }

    setSaving(true)
    setError(null)
    try {
      await onSave(result.hours)
      setDraft(formatHours(result.hours))
    } catch (err) {
      // Keep the typed value so the manager can retry; the grid still shows
      // the old capacity because it only changes on success.
      setError(err instanceof Error ? err.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  // Escape throws away the draft and any error, back to the saved value.
  function reset() {
    setDraft(formatHours(weeklyHours))
    setError(null)
  }

  return (
    // noValidate: skip the browser's own step/min/max tooltip so our inline
    // message (validateHours) is what the manager sees, the same as server errors.
    <form className="capacity-input" onSubmit={save} noValidate>
      <input
        type="number"
        inputMode="decimal"
        min={0}
        max={MAX_WEEKLY_HOURS}
        step={0.25}
        value={draft}
        disabled={saving}
        aria-label={`Weekly hours for ${name}`}
        aria-invalid={error !== null}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') reset()
        }}
      />
      {saving && <span role="status">Saving…</span>}
      {!saving && isChanged && (
        <>
          <button type="submit">{error ? 'Retry' : 'Save'}</button>
          <button type="button" onClick={reset}>
            Cancel
          </button>
        </>
      )}
      {error && (
        <span id={errorId} className="save-error" role="alert">
          Not saved: {error}
        </span>
      )}
    </form>
  )
}
