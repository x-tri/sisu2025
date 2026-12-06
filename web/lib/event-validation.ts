export const EVENT_NAMES = [
  'page_view',
  'simulate',
  'result_view',
  'result_gap',
  'result_pass',
  'offer_click',
  'lead_submit',
] as const
export type EventName = typeof EVENT_NAMES[number]

export const MAX_EVENT_BODY_BYTES = 2048

export interface FunnelEventRow {
  session_id: string
  event: EventName
  path: string
  course_code: number | null
  position: string | null
  gap: number | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const POSITION = /^[a-z0-9_]{1,40}$/
const UTM_VALUE = /^[\w.\-~ %+]{1,100}$/

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign'] as const
export type UtmKey = typeof UTM_KEYS[number]
export type UtmFields = Record<UtmKey, string | null>

type Field<T> = { ok: true; value: T } | { ok: false }

const absent = (v: unknown): boolean => v === undefined || v === null

export function parseObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>
    }
  } catch {
    // corpo inválido
  }
  return null
}

export function parseCourseCode(v: unknown): Field<number | null> {
  if (absent(v)) return { ok: true, value: null }
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 99_999_999) {
    return { ok: true, value: v }
  }
  return { ok: false }
}

export function parseGap(v: unknown): Field<number | null> {
  if (absent(v)) return { ok: true, value: null }
  if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 2000) {
    return { ok: true, value: Math.round(v * 100) / 100 }
  }
  return { ok: false }
}

export function parseUtms(body: Record<string, unknown>): Field<UtmFields> {
  const out: UtmFields = { utm_source: null, utm_medium: null, utm_campaign: null }
  for (const key of UTM_KEYS) {
    const v = body[key]
    if (absent(v) || v === '') continue
    if (typeof v !== 'string' || !UTM_VALUE.test(v)) return { ok: false }
    out[key] = v
  }
  return { ok: true, value: out }
}

export function parseEventBody(raw: string): ParseResult<FunnelEventRow> {
  if (Buffer.byteLength(raw) > MAX_EVENT_BODY_BYTES) return { ok: false, error: 'too_large' }
  const body = parseObject(raw)
  if (!body) return { ok: false, error: 'invalid_json' }

  const { session_id: sessionId, event, path, position } = body
  if (typeof sessionId !== 'string' || !UUID_V4.test(sessionId)) {
    return { ok: false, error: 'invalid_session_id' }
  }
  if (typeof event !== 'string' || !(EVENT_NAMES as readonly string[]).includes(event)) {
    return { ok: false, error: 'invalid_event' }
  }
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.length > 200 ||
    /[?#]/.test(path)
  ) {
    return { ok: false, error: 'invalid_path' }
  }
  if (!absent(position) && (typeof position !== 'string' || !POSITION.test(position))) {
    return { ok: false, error: 'invalid_position' }
  }
  const courseCode = parseCourseCode(body.course_code)
  if (!courseCode.ok) return { ok: false, error: 'invalid_course_code' }
  const gap = parseGap(body.gap)
  if (!gap.ok) return { ok: false, error: 'invalid_gap' }
  const utms = parseUtms(body)
  if (!utms.ok) return { ok: false, error: 'invalid_utm' }

  return {
    ok: true,
    value: {
      session_id: sessionId,
      event: event as EventName,
      path,
      course_code: courseCode.value,
      position: typeof position === 'string' ? position : null,
      gap: gap.value,
      ...utms.value,
    },
  }
}
