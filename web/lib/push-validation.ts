import { parseObject } from '@/lib/event-validation'

export const MAX_PUSH_BODY_BYTES = 2048
export const MAX_FOLLOWED_COURSES = 30

export type PushEnvironment = 'sandbox' | 'production'
export type PushPlatform = 'ios' | 'android'

export interface PushDeviceRow {
  token: string
  platform: PushPlatform
  environment: PushEnvironment
  courses: number[]
  general: boolean
}

export interface BroadcastMessage {
  title: string
  body: string
  course_code: number | null
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

// APNs device tokens are hex (sent lowercase); FCM registration tokens are case-sensitive
// base64url-like text with a colon, about 160 characters today.
const APNS_TOKEN = /^[0-9a-f]{64,200}$/
// Postgres ARE caps repetition counts at 255, so the database constraint also uses 255.
const FCM_TOKEN = /^[A-Za-z0-9_:-]{100,255}$/

const isCourseCode = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 99_999_999

/**
 * The app sends its whole state on every launch and every change: token, platform, environment,
 * followed courses and the general-alerts switch. The server keeps exactly that.
 */
export function parsePushDeviceBody(raw: string): ParseResult<PushDeviceRow> {
  const body = parseObject(raw)
  if (!body) return { ok: false, error: 'invalid_json' }

  // The iOS app 1.1 sends no platform, so a missing one means iOS.
  const platform = body.platform ?? 'ios'
  if (platform !== 'ios' && platform !== 'android') return { ok: false, error: 'invalid_platform' }

  const given = typeof body.token === 'string' ? body.token : ''
  const token = platform === 'ios' ? given.toLowerCase() : given
  if (!(platform === 'ios' ? APNS_TOKEN : FCM_TOKEN).test(token)) return { ok: false, error: 'invalid_token' }

  if (body.environment !== 'sandbox' && body.environment !== 'production') {
    return { ok: false, error: 'invalid_environment' }
  }

  if (!Array.isArray(body.courses) || !body.courses.every(isCourseCode)) {
    return { ok: false, error: 'invalid_courses' }
  }
  const courses = Array.from(new Set(body.courses as number[])).sort((a, b) => a - b)
  if (courses.length > MAX_FOLLOWED_COURSES) return { ok: false, error: 'too_many_courses' }

  if (typeof body.general !== 'boolean') return { ok: false, error: 'invalid_general' }

  return { ok: true, value: { token, platform, environment: body.environment, courses, general: body.general } }
}

export function parseBroadcastBody(raw: string): ParseResult<BroadcastMessage> {
  const body = parseObject(raw)
  if (!body) return { ok: false, error: 'invalid_json' }
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  const text = typeof body.body === 'string' ? body.body.trim() : ''
  if (!title || title.length > 80) return { ok: false, error: 'invalid_title' }
  if (!text || text.length > 300) return { ok: false, error: 'invalid_body' }
  const code = body.course_code ?? null
  if (code !== null && !isCourseCode(code)) return { ok: false, error: 'invalid_course_code' }
  return { ok: true, value: { title, body: text, course_code: code } }
}

/** Brazilian notation with two decimals, as the app shows scores: 812,40. */
export function formatScore(value: number): string {
  return value.toFixed(2).replace('.', ',')
}

/** The text of a cut score change. Generic on purpose: the student's scores never leave the phone. */
export function cutChangeMessage(
  course: { name: string; university: string | null },
  previous: number,
  current: number,
): { title: string; body: string } {
  const delta = current - previous
  const direction = delta > 0 ? 'subiu' : 'caiu'
  const place = course.university ? ` – ${course.university}` : ''
  return {
    title: `${course.name}${place}`,
    body: `A nota de corte da ampla concorrência ${direction} para ${formatScore(current)} ` +
      `(${delta > 0 ? '+' : '−'}${formatScore(Math.abs(delta))}). Toque para ver se você passaria.`,
  }
}

/** Constant-time check of the Bearer secret that guards the sending routes. */
export function hasSecret(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header) return false
  const given = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (given.length !== secret.length) return false
  let diff = 0
  for (let i = 0; i < secret.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i)
  return diff === 0
}
