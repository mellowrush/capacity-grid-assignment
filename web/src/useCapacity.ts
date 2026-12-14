// useCapacity.ts — loads GET /api/capacity for a range and tracks
// loading / error / ready state, plus updatePerson for editing weekly hours.
// Used by CapacityGrid.tsx.
import { useCallback, useEffect, useState } from 'react'
import { fetchCapacity, updatePerson as patchPerson, type CapacityResponse } from './api'

export type CapacityState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CapacityResponse }

export function useCapacity(from: string, to: string) {
  const [state, setState] = useState<CapacityState>({ status: 'loading' })
  // Bumping this number re-runs the effect: that's how "Retry" works.
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    // Abort the previous request when the range changes, so a slow old
    // response can never overwrite a newer one.
    const controller = new AbortController()
    setState({ status: 'loading' })

    fetchCapacity(from, to, controller.signal)
      .then((data) => setState({ status: 'ready', data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        const message = error instanceof Error ? error.message : 'Could not load capacity.'
        setState({ status: 'error', message })
      })

    return () => controller.abort()
  }, [from, to, reloadCount])

  const reload = useCallback(() => setReloadCount((count) => count + 1), [])

  // updatePerson saves new weekly hours, then patches just that person from the
  // server's response. Allocations don't change when capacity does, so there is
  // nothing else to refetch; the cells recompute over/full/under from weeklyHours.
  // Nothing changes on screen until the server confirms (no optimistic update),
  // and on failure the error is re-thrown for the row to show.
  const updatePerson = useCallback(async (id: number, weeklyHours: number) => {
    const saved = await patchPerson(id, weeklyHours)
    setState((current) => {
      if (current.status !== 'ready') return current
      const people = current.data.people.map((person) =>
        person.id === saved.id ? { ...person, weeklyHours: saved.weeklyHours } : person,
      )
      return { status: 'ready', data: { ...current.data, people } }
    })
  }, [])

  return { state, reload, updatePerson }
}
