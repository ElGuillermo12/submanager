export type Profile = {name: string; surname: string; csrf: string; role: string}
export type Subscription = {
  id: number; service: string; category: string; cents: number; annual: number
  cadence: 'monthly' | 'yearly'; day: number; month: number | null
  first: string; next: string | null; cancelled: string | null
  website: string | null; notes: string
}
export type Month = {start: string; monthly: number; yearly: number}
export type Dashboard = {
  today: string; until: string; annual: number; remaining: number; count: number
  months: Month[]; items: Subscription[]; categories: {id: number; name: string}[]
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

export async function api<T>(path: string, body?: unknown, csrf?: string): Promise<T> {
  const response = await fetch('/api/' + path, body === undefined ? {} : {
    method: 'POST', headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf || ''},
    body: JSON.stringify(body)
  }).catch(() => { throw new Error('No hi ha connexió. Torna-ho a provar.') })
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    if (response.status === 401 && path !== 'login' && path !== 'session') window.dispatchEvent(new Event('expired'))
    throw new ApiError(response.status, data?.detail || 'No s’ha pogut completar la petició.')
  }
  return data
}

export const euro = (cents: number) => (cents / 100).toLocaleString('ca-ES', {
  style: 'currency', currency: 'EUR'
})
export const calendar = (iso: string, options: Intl.DateTimeFormatOptions = {
  day: 'numeric', month: 'short', year: 'numeric'
}) => new Date(iso).toLocaleDateString('ca-ES', {timeZone: 'UTC', ...options})
export const months = ['gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre']
export const period = (s: Subscription) => s.month ? 'Anual' : 'Mensual'
export const rule = (s: Subscription) => s.month
  ? 'El ' + calendar('2000-' + String(s.month).padStart(2, '0') + '-' + String(s.day).padStart(2, '0'),
      {day: 'numeric', month: 'long'}) + ' de cada any'
  : 'El ' + s.day + ' de cada mes'
