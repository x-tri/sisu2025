import { resolveUniversityAcronym } from '@/lib/institution-acronyms'
import type { CourseSearchItem } from '@/types/course'

/** One ampla concorrência row of `cut_scores`. */
export interface DashboardScoreRow {
  course_id: number
  applicants?: number | null
  vacancies: number | null
  cut_score?: number | null
}

export interface DashboardOffer {
  code: number
  name: string
  university: string | null
  universityAcronym: string | null
  state: string | null
  vacancies: number | null
  applicants?: number
  cutoff?: number
}

/** One simulation event of `funnel_events`. */
export interface DashboardEventRow {
  event: string
  session_id: string
  course_code: number | null
  created_at?: string
}

/**
 * What was simulated on the site and in the app, over the last `days`. A "student"
 * is one session id (a browser tab or one launch of the app), not one person.
 */
export interface DashboardTrending {
  /** Days the events really cover, at most the window asked: less while the count is young. */
  days: number
  /** Oldest event counted, ISO 8601; null when the rows carry no date. */
  since: string | null
  students: number
  simulations: number
  /** Share of the simulations with a verdict that would pass, from 0 to 1. */
  passRate: number | null
  /** `share` is the part of the students who simulated the course, from 0 to 1. */
  courses: Array<{ name: string; students: number; share: number }>
}

export interface DashboardStats {
  /** Null while too few students simulated for a ranking to mean anything. */
  trending: DashboardTrending | null
  /**
   * `courses`, `institutions` and `states` count the ampla offers of `edition` (the cut score
   * edition), or the whole catalog when it is null. `applications` sums the ampla
   * applicants of `mostChosen.edition`.
   */
  totals: { edition: number | null; courses: number; institutions: number; states: number; applications: number }
  /** Applications summed over every offer with the same course name. */
  mostChosen: { edition: number | null; courses: Array<{ name: string; applicants: number; offers: number }> }
  mostDisputed: { edition: number | null; offers: DashboardOffer[] }
  highestCutoffs: { edition: number | null; offers: DashboardOffer[] }
  generatedAt: string
}

const TOP = 10
// Below this, one student moves a share by several points.
const MIN_TRENDING_STUDENTS = 30

const DAY_MS = 24 * 60 * 60_000

/**
 * Ranking of the courses students simulated. A student counts once per course,
 * however many offers of it they opened. `events` are the result events of the
 * last `days`; a session id stands for one student. `days` in the answer is the
 * part of that window the events really cover, counted from the oldest one.
 */
export function buildTrending(
  catalog: CourseSearchItem[],
  events: DashboardEventRow[],
  days: number,
  now = new Date(),
): DashboardTrending | null {
  const names = new Map(catalog.map(course => [course.code, course.name.trim()]))
  const students = new Set<string>()
  const byName = new Map<string, Set<string>>()
  let simulations = 0
  let passed = 0
  let missed = 0
  let oldest = Infinity
  for (const row of events) {
    const name = row.course_code === null ? undefined : names.get(row.course_code)
    if (!name) continue
    const at = row.created_at ? Date.parse(row.created_at) : NaN
    if (at < oldest) oldest = at
    if (row.event === 'result_pass') passed += 1
    if (row.event === 'result_gap') missed += 1
    if (row.event !== 'result_view') continue
    simulations += 1
    students.add(row.session_id)
    byName.set(name, (byName.get(name) || new Set<string>()).add(row.session_id))
  }
  if (students.size < MIN_TRENDING_STUDENTS) return null

  const dated = Number.isFinite(oldest)
  // Rounded up, so events from the 6th read on the 15th cover 10 days, the 6th and the 15th included.
  const covered = dated ? Math.ceil((now.getTime() - oldest) / DAY_MS) : days
  return {
    days: Math.min(days, Math.max(1, covered)),
    since: dated ? new Date(oldest).toISOString() : null,
    students: students.size,
    simulations,
    passRate: passed + missed > 0 ? passed / (passed + missed) : null,
    courses: Array.from(byName, ([name, sessions]) => (
      { name, students: sessions.size, share: sessions.size / students.size }
    )).sort((left, right) => right.students - left.students || left.name.localeCompare(right.name, 'pt-BR'))
      .slice(0, TOP),
  }
}

/**
 * Rankings for the app's home dashboard. `applicantRows` are every ampla row of
 * the latest edition that published applicants; `cutoffRows` are the highest
 * ampla cut scores of the latest edition, already sorted.
 */
export function buildDashboardStats(
  catalog: CourseSearchItem[],
  applicants: { edition: number | null; rows: DashboardScoreRow[] },
  cutoffs: { edition: number | null; rows: DashboardScoreRow[] },
  trending: DashboardTrending | null = null,
  now = new Date(),
  /** Course ids of the ampla offers of `cutoffs.edition`; null counts the whole catalog. */
  offerIds: number[] | null = null,
): DashboardStats {
  const courses = new Map(catalog.map(course => [course.id, course]))
  // The catalog keeps every course of every edition; the totals describe the current one.
  const counted = offerIds === null
    ? catalog
    : Array.from(new Set(offerIds)).flatMap(id => courses.get(id) || [])
  const offer = (row: DashboardScoreRow): DashboardOffer | null => {
    const course = courses.get(row.course_id)
    return course ? {
      code: course.code,
      name: course.name,
      university: course.university,
      universityAcronym: resolveUniversityAcronym(course.university),
      state: course.state,
      vacancies: row.vacancies,
    } : null
  }

  const byName = new Map<string, { name: string; applicants: number; offers: number }>()
  const disputed: DashboardOffer[] = []
  let applications = 0
  for (const row of applicants.rows) {
    const item = offer(row)
    if (!item || !row.applicants || row.applicants <= 0) continue
    applications += row.applicants
    disputed.push({ ...item, applicants: row.applicants })
    const name = item.name.trim()
    const group = byName.get(name) || { name, applicants: 0, offers: 0 }
    group.applicants += row.applicants
    group.offers += 1
    byName.set(name, group)
  }

  const distinct = (values: Array<string | null>) => (
    new Set(values.flatMap(value => value?.trim().toLocaleLowerCase('pt-BR') || [])).size
  )

  return {
    trending,
    totals: {
      edition: offerIds === null ? null : cutoffs.edition,
      courses: counted.length,
      institutions: distinct(counted.map(course => course.university)),
      states: distinct(counted.map(course => course.state)),
      applications,
    },
    mostChosen: {
      edition: applicants.edition,
      courses: Array.from(byName.values()).sort((left, right) => right.applicants - left.applicants).slice(0, TOP),
    },
    mostDisputed: {
      edition: applicants.edition,
      offers: disputed.sort((left, right) => right.applicants! - left.applicants!).slice(0, TOP),
    },
    highestCutoffs: {
      edition: cutoffs.edition,
      offers: cutoffs.rows.flatMap(row => {
        const item = offer(row)
        // A zero cut score means "no data" in the database.
        return item && row.cut_score && row.cut_score > 0 ? [{ ...item, cutoff: row.cut_score }] : []
      }).slice(0, TOP),
    },
    generatedAt: now.toISOString(),
  }
}
