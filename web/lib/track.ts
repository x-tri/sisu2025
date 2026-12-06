import type { EventName } from '@/lib/event-validation'

export interface TrackProps {
  course_code?: number
  position?: string
  gap?: number
}

const SID_KEY = 'xtri_sid'
const UTM_KEY = 'xtri_utm'
const UTM_PARAMS = ['utm_source', 'utm_medium', 'utm_campaign'] as const

let memorySid: string | null = null

export function getSessionId(): string {
  try {
    const stored = sessionStorage.getItem(SID_KEY)
    if (stored) return stored
    const created = crypto.randomUUID()
    sessionStorage.setItem(SID_KEY, created)
    return created
  } catch {
    memorySid ??= crypto.randomUUID()
    return memorySid
  }
}

export function getUtm(): Record<string, string> {
  try {
    const stored = sessionStorage.getItem(UTM_KEY)
    if (stored) return JSON.parse(stored) as Record<string, string>
    const search = new URLSearchParams(location.search)
    const utm: Record<string, string> = {}
    for (const key of UTM_PARAMS) {
      const value = search.get(key)
      if (value) utm[key] = value.slice(0, 100)
    }
    sessionStorage.setItem(UTM_KEY, JSON.stringify(utm))
    return utm
  } catch {
    return {}
  }
}

export function track(event: EventName, props: TrackProps = {}): void {
  if (typeof window === 'undefined') return
  try {
    const json = JSON.stringify({
      session_id: getSessionId(),
      event,
      path: location.pathname,
      ...props,
      ...getUtm(),
    })
    const sent =
      typeof navigator.sendBeacon === 'function' &&
      navigator.sendBeacon('/api/events', new Blob([json], { type: 'text/plain' }))
    if (!sent) {
      fetch('/api/events', {
        method: 'POST',
        body: json,
        headers: { 'content-type': 'text/plain' },
        keepalive: true,
      }).catch(() => {})
    }
  } catch {
    // medição nunca pode quebrar a navegação
  }
}
