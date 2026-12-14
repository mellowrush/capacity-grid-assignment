// api.ts — typed calls to the Go API. Types mirror the Go structs in
// api/capacity.go and api/people.go 1:1. Used by useCapacity.ts.

export type CapacityResponse = {
  from: string // Monday of the first week (YYYY-MM-DD)
  to: string // Sunday of the last week
  weeks: string[] // Monday of each week, in order
  people: PersonCapacity[]
}

export type PersonCapacity = {
  id: number
  name: string
  weeklyHours: number
  allocated: number[] // same order and length as weeks
}

export type Person = {
  id: number
  name: string
  weeklyHours: number
}

// ApiError carries the server's own message ({ "error": "..." }) so the UI
// can show it as-is.
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function fetchCapacity(
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<CapacityResponse> {
  const query = new URLSearchParams({ from, to })
  const response = await request(`/api/capacity?${query}`, { signal })
  return (await response.json()) as CapacityResponse
}

export async function updatePerson(id: number, weeklyHours: number): Promise<Person> {
  const response = await request(`/api/people/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ weeklyHours }),
  })
  return (await response.json()) as Person
}

// request wraps fetch so every failure becomes an ApiError with a readable message:
// network down, proxy errors (non-JSON body) and the API's own 4xx/5xx.
async function request(url: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'Could not reach the server. Check your connection and try again.')
  }
  if (response.ok) return response

  const message = await readErrorMessage(response)
  throw new ApiError(response.status, message)
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown }
    if (typeof body.error === 'string') return body.error
  } catch {
    // Not JSON — e.g. the dev proxy's 502 when the API is down.
  }
  if (response.status >= 500) return 'The server had a problem. Try again in a moment.'
  return `Request failed (${response.status}).`
}
