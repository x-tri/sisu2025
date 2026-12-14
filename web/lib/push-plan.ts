import { cutChangeMessage, formatScore, type PushEnvironment, type PushPlatform } from '@/lib/push-validation'

export interface FollowingDevice {
  token: string
  platform: PushPlatform
  environment: PushEnvironment
  courses: number[]
}

export interface CourseCut {
  code: number
  name: string
  university: string | null
  year: number
  cut: number
}

export interface Snapshot {
  course_code: number
  year: number
  cut_score: number
}

export interface PlannedPush {
  token: string
  platform: PushPlatform
  environment: PushEnvironment
  title: string
  body: string
  courseCode: number | null
}

/** What a course's change means for the student, or null when nothing worth a push happened. */
export function describeChange(course: CourseCut, snapshot: Snapshot | undefined) {
  // First sighting (e.g. right after deploy): remember it, announce nothing.
  if (!snapshot) return null
  if (course.year > snapshot.year) {
    const place = course.university ? ` – ${course.university}` : ''
    return {
      title: `${course.name}${place}`,
      body: `Saiu a nota de corte do SISU ${course.year} na ampla concorrência: ${formatScore(course.cut)}. ` +
        'Toque para ver se você passaria.',
    }
  }
  if (course.year < snapshot.year) return null
  // Scores are stored with two decimals; anything smaller is noise.
  if (Math.abs(course.cut - Number(snapshot.cut_score)) < 0.005) return null
  return cutChangeMessage(course, Number(snapshot.cut_score), course.cut)
}

/**
 * One push per device per run: the course's own message when one followed course changed,
 * a summary when several did, so a busy night never buzzes a phone ten times.
 */
export function planCutChanges(
  devices: FollowingDevice[],
  courses: CourseCut[],
  snapshots: Snapshot[],
): { pushes: PlannedPush[]; changed: number[] } {
  const previous = new Map(snapshots.map(s => [s.course_code, s]))
  const messages = new Map<number, { title: string; body: string }>()
  for (const course of courses) {
    const message = describeChange(course, previous.get(course.code))
    if (message) messages.set(course.code, message)
  }

  const pushes: PlannedPush[] = []
  for (const device of devices) {
    const hits = device.courses.filter(code => messages.has(code))
    if (hits.length === 0) continue
    if (hits.length === 1) {
      pushes.push({ token: device.token, platform: device.platform, environment: device.environment, ...messages.get(hits[0])!, courseCode: hits[0] })
    } else {
      pushes.push({
        token: device.token,
        platform: device.platform,
        environment: device.environment,
        title: 'Notas de corte atualizadas',
        body: `${hits.length} cursos que você acompanha tiveram a nota de corte alterada. Toque para conferir.`,
        courseCode: null,
      })
    }
  }
  return { pushes, changed: Array.from(messages.keys()) }
}
