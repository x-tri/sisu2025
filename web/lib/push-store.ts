import { apnsConfig, isDeadToken, sendToTokens, type ApnsConfig, type SendResult } from '@/lib/apns'
import { fcmConfig, isDeadFcmToken, sendToFcmTokens, type FcmConfig } from '@/lib/fcm'
import type { CourseCut, FollowingDevice, PlannedPush, Snapshot } from '@/lib/push-plan'
import type { PushDeviceRow, PushEnvironment, PushPlatform } from '@/lib/push-validation'
import { supabase } from '@/lib/supabase'

const PAGE = 1000
const AMPLA = 41

async function all<T>(table: string, params: Record<string, string>): Promise<T[]> {
  const rows: T[] = []
  for (let offset = 0; ; offset += PAGE) {
    const query = new URLSearchParams({ ...params, limit: String(PAGE), offset: String(offset) })
    const result = await supabase.request<T[]>(`${table}?${query}`)
    if (result.error) throw new Error(`${table}: ${result.error}`)
    const page = result.data || []
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

/** A token as a PostgREST filter value: FCM tokens carry ':' and '-', so quote and encode them. */
const quoted = (token: string) => encodeURIComponent(`"${token}"`)

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Keeps exactly the state the app sent; a device that wants nothing is removed. */
export async function saveDevice(row: PushDeviceRow): Promise<string | null> {
  if (row.courses.length === 0 && !row.general) {
    const { error } = await supabase.request(`push_devices?token=eq.${quoted(row.token)}`, { method: 'DELETE' })
    return error
  }
  const { error } = await supabase.request('push_devices?on_conflict=token', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  })
  return error
}

export async function followingDevices(): Promise<FollowingDevice[]> {
  return all<FollowingDevice>('push_devices', {
    select: 'token,platform,environment,courses', courses: 'neq.{}', order: 'token.asc',
  })
}

export async function generalDevices(): Promise<Array<{ token: string; platform: PushPlatform; environment: PushEnvironment }>> {
  return all('push_devices', { select: 'token,platform,environment', general: 'is.true', order: 'token.asc' })
}

/** Latest-edition ampla concorrência cut score of each course code. */
export async function latestCuts(codes: number[]): Promise<CourseCut[]> {
  const result: CourseCut[] = []
  for (const group of chunks(codes, 200)) {
    const courses = await all<{ id: number; code: number; name: string; university: string | null }>('courses', {
      select: 'id,code,name,university', code: `in.(${group.join(',')})`, order: 'id.asc',
    })
    if (courses.length === 0) continue
    const byId = new Map(courses.map(c => [c.id, c]))
    const scores = await all<{ course_id: number; year: number; cut_score: number | null }>('cut_scores', {
      select: 'course_id,year,cut_score',
      course_id: `in.(${courses.map(c => c.id).join(',')})`,
      modality_code: `eq.${AMPLA}`,
      order: 'year.desc,captured_at.desc',
    })
    const seen = new Set<number>()
    for (const score of scores) {
      if (seen.has(score.course_id)) continue
      seen.add(score.course_id)  // only the latest edition counts, even without a cut yet
      const course = byId.get(score.course_id)
      // A zero or empty cut means "no data yet", never a real cut score.
      if (!course || !score.cut_score || score.cut_score <= 0) continue
      result.push({ code: course.code, name: course.name, university: course.university, year: score.year, cut: Number(score.cut_score) })
    }
  }
  return result
}

export async function snapshots(codes: number[]): Promise<Snapshot[]> {
  const rows: Snapshot[] = []
  for (const group of chunks(codes, 200)) {
    rows.push(...await all<Snapshot>('push_course_cuts', {
      select: 'course_code,year,cut_score', course_code: `in.(${group.join(',')})`, order: 'course_code.asc',
    }))
  }
  return rows
}

export async function saveSnapshots(cuts: CourseCut[]): Promise<void> {
  const now = new Date().toISOString()
  for (const group of chunks(cuts, 500)) {
    const { error } = await supabase.request('push_course_cuts?on_conflict=course_code', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(group.map(c => ({ course_code: c.code, year: c.year, cut_score: c.cut, updated_at: now }))),
    })
    if (error) throw new Error(`push_course_cuts: ${error}`)
  }
}

export async function deleteTokens(tokens: string[]): Promise<void> {
  for (const group of chunks(tokens, 100)) {
    await supabase.request(`push_devices?token=in.(${group.map(quoted).join(',')})`, { method: 'DELETE' })
  }
}

export interface DeliveryReport {
  sent: number
  failed: number
  removed: number
}

export interface PushConfigs {
  apns: ApnsConfig | null
  fcm: FcmConfig | null
}

/** Each service is configured on its own; the routes refuse to run only when neither is. */
export function pushConfigs(): PushConfigs | null {
  const configs = { apns: apnsConfig(), fcm: fcmConfig() }
  return configs.apns || configs.fcm ? configs : null
}

/** Sends, then forgets the tokens Apple or Google say are gone for good. */
export async function deliver(configs: PushConfigs, pushes: PlannedPush[], collapseId?: string): Promise<DeliveryReport> {
  const results: SendResult[] = []
  const dead: string[] = []
  // Pushes with the same text share one connection (APNs) or one access token (FCM).
  const groups = new Map<string, PlannedPush[]>()
  for (const push of pushes) {
    const key = JSON.stringify([push.platform, push.environment, push.title, push.body, push.courseCode])
    groups.set(key, [...(groups.get(key) || []), push])
  }
  for (const group of Array.from(groups.values())) {
    const first = group[0]
    const tokens = group.map(p => p.token)
    const message = {
      title: first.title,
      body: first.body,
      courseCode: first.courseCode,
      collapseId: collapseId ?? (first.courseCode ? `course-${first.courseCode}` : undefined),
    }
    if (first.platform === 'android') {
      if (!configs.fcm) continue  // not configured yet: those devices simply get nothing
      const sent = await sendToFcmTokens(configs.fcm, tokens, message)
      results.push(...sent)
      dead.push(...sent.filter(isDeadFcmToken).map(r => r.token))
    } else {
      if (!configs.apns) continue
      const sent = await sendToTokens(configs.apns, first.environment, tokens, message)
      results.push(...sent)
      dead.push(...sent.filter(isDeadToken).map(r => r.token))
    }
  }
  if (dead.length) await deleteTokens(dead)
  const sent = results.filter(r => r.status === 200).length
  return { sent, failed: results.length - sent, removed: dead.length }
}
