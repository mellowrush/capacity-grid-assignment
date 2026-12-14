// CapacityGrid.test.tsx — saving weekly hours: success updates the row from the
// PATCH response without refetching; failure keeps the old value on screen and
// shows the server's message. fetch is mocked, so no API is needed.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { CapacityResponse } from './api'
import { CapacityGrid } from './CapacityGrid'

const capacity: CapacityResponse = {
  from: '2026-01-05',
  to: '2026-01-11',
  weeks: ['2026-01-05'],
  people: [{ id: 4, name: 'Dee Okafor', weeklyHours: 40, allocated: [45] }],
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

// mockApi answers GET /api/capacity with the fixture and PATCH with `patchResponse`.
function mockApi(patchResponse: () => Response) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    init?.method === 'PATCH' ? patchResponse() : json(200, capacity),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function renderDeeRow() {
  render(<CapacityGrid from="2026-01-05" to="2026-01-09" />)
  const row = (await screen.findByText('Dee Okafor')).closest('tr')!
  return within(row)
}

function saveHours(row: Awaited<ReturnType<typeof renderDeeRow>>, value: string) {
  fireEvent.change(row.getByLabelText('Weekly hours for Dee Okafor'), { target: { value } })
  fireEvent.click(row.getByRole('button', { name: /Save|Retry/ }))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('a successful save updates the row from the response, without refetching', async () => {
  const fetchMock = mockApi(() => json(200, { id: 4, name: 'Dee Okafor', weeklyHours: 48 }))
  const row = await renderDeeRow()
  expect(row.getByText(/\+5 over/)).toBeTruthy()

  saveHours(row, '48')

  expect(await row.findByText('45 / 48')).toBeTruthy()
  expect(row.queryByText(/over/)).toBeNull()
  const gets = fetchMock.mock.calls.filter(([, init]) => init?.method !== 'PATCH')
  expect(gets).toHaveLength(1) // only the initial load
})

test('a failed save keeps the old value, shows the error and keeps the typed value', async () => {
  mockApi(() => json(500, { error: 'could not save weekly hours' }))
  const row = await renderDeeRow()

  saveHours(row, '48')

  expect((await row.findByRole('alert')).textContent).toContain('could not save weekly hours')
  expect(row.getByText('45 / 40')).toBeTruthy() // grid still shows the saved capacity
  expect(row.getByText(/\+5 over/)).toBeTruthy()
  const input = row.getByLabelText<HTMLInputElement>('Weekly hours for Dee Okafor')
  expect(input.value).toBe('48') // typed value kept for a retry
  expect(row.getByRole('button', { name: 'Retry' })).toBeTruthy()
})

test('an invalid value is rejected without calling the API', async () => {
  const fetchMock = mockApi(() => json(200, {}))
  const row = await renderDeeRow()

  saveHours(row, '33.3')

  expect(row.getByRole('alert').textContent).toContain('steps of 0.25')
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false)
})
