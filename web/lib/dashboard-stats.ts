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

export interface DashboardStats {
  totals: { courses: number; institutions: number; states: number; applications: number }
  /** Applications summed over every offer with the same course name. */
  mostChosen: { edition: number | null; courses: Array<{ name: string; applicants: number; offers: number }> }
  mostDisputed: { edition: number | null; offers: DashboardOffer[] }
  highestCutoffs: { edition: number | null; offers: DashboardOffer[] }
  generatedAt: string
}

const TOP = 10

/**
 * Rankings for the app's home dashboard. `applicantRows` are every ampla row of
 * the latest edition that published applicants; `cutoffRows` are the highest
 * ampla cut scores of the latest edition, already sorted.
 */
export function buildDashboardStats(
  catalog: CourseSearchItem[],
  applicants: { edition: number | null; rows: DashboardScoreRow[] },
  cutoffs: { edition: number | null; rows: DashboardScoreRow[] },
  now = new Date(),
): DashboardStats {
  const courses = new Map(catalog.map(course => [course.id, course]))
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
    totals: {
      courses: catalog.length,
      institutions: distinct(catalog.map(course => course.university)),
      states: distinct(catalog.map(course => course.state)),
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
