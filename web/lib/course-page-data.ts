import { cache } from 'react'

import { buildCourseReference } from '@/lib/course-reference'
import { AMPLA_MODALITY_ID, groupCoursesByUniversity, type UniversityGroup } from '@/lib/course-seo'
import {
  buildMedicineOffer,
  groupMedicineByUniversity,
  isMedicineCourse,
  type MedicineOffer,
  type MedicineUniversity,
} from '@/lib/medicine-seo'
import { groupOffersByCourse, type CourseGroup } from '@/lib/course-aggregate'
import { SEO_REVALIDATE_SECONDS, supabase, type Course, type CourseWeights, type CutScore } from '@/lib/supabase'
import type { CourseReference, CourseSearchItem, CourseWeightVector } from '@/types/course'

export interface CoursePageData {
  course: Course
  latestWeights: CourseWeights | null
  references: CourseReference[]
}

/**
 * Course, weights and note references for the public course page.
 * Returns null when the course does not exist; throws when the database fails,
 * so a transient error is never rendered (or cached) as "not found".
 */
export const loadCoursePage = cache(async (code: number): Promise<CoursePageData | null> => {
  const result = await supabase.getFullCourseData(code)
  if (!result.data) {
    if (result.error && result.error !== 'Course not found') throw new Error(result.error)
    return null
  }

  const { weights, cut_scores: cutScores, ...course } = result.data
  const now = new Date()
  const weightsByEdition = new Map(weights.map(weight => [weight.year, weight]))
  const references = cutScores
    .map(score => buildCourseReference(course.code, score, weightsByEdition.get(score.year) || null, now))
    .filter((reference): reference is CourseReference => reference !== null)

  return { course, latestWeights: weights[0] || null, references }
})

export const loadCourseCatalog = cache(async (): Promise<CourseSearchItem[]> => {
  const result = await supabase.getCourseCatalog()
  if (!result.data) throw new Error(result.error || 'Course catalog unavailable')
  return result.data
})

export const loadUniversities = cache(async (): Promise<UniversityGroup[]> => (
  groupCoursesByUniversity(await loadCourseCatalog())
))

const MEDICINE_BATCH_SIZE = 80

/** Every Medicina offer of the catalog with its ampla concorrência cut-offs. */
export const loadMedicineOffers = cache(async (): Promise<MedicineOffer[]> => {
  const courses = (await loadCourseCatalog()).filter(course => isMedicineCourse(course.name))
  const scoresByCourse = new Map<number, CutScore[]>()

  for (let start = 0; start < courses.length; start += MEDICINE_BATCH_SIZE) {
    const batch = courses.slice(start, start + MEDICINE_BATCH_SIZE)
    const result = await supabase.getCoursePreviewCutScores(
      batch.map(course => course.id),
      Number(AMPLA_MODALITY_ID),
    )
    if (result.error) throw new Error(result.error)
    for (const score of result.data || []) {
      const list = scoresByCourse.get(score.course_id) ?? []
      list.push(score)
      scoresByCourse.set(score.course_id, list)
    }
  }

  const now = new Date()
  return courses.map(course => {
    const references = (scoresByCourse.get(course.id) ?? [])
      .map(score => buildCourseReference(course.code, score, null, now))
      .filter((reference): reference is CourseReference => reference !== null)
    return buildMedicineOffer(course, references)
  })
})

export async function loadUniversity(slug: string): Promise<UniversityGroup | null> {
  return (await loadUniversities()).find(university => university.slug === slug) ?? null
}

export async function loadMedicineUniversity(slug: string): Promise<MedicineUniversity | null> {
  return groupMedicineByUniversity(await loadMedicineOffers()).find(university => university.slug === slug) ?? null
}

export const loadEditionCutoffs = cache(async (): Promise<{ edition: number; byCourseId: Map<number, number> } | null> => {
  const latest = await supabase.getLatestAmplaEdition(SEO_REVALIDATE_SECONDS)
  if (latest.error) throw new Error(latest.error)
  if (latest.data === null) return null

  const cutoffs = await supabase.getAmplaCutoffsByEdition(latest.data, SEO_REVALIDATE_SECONDS)
  if (!cutoffs.data) throw new Error(cutoffs.error || 'Edition cut-offs unavailable')

  const byCourseId = new Map<number, number>()
  for (const row of cutoffs.data) {
    if (row.cut_score > 0 && row.cut_score <= 1000) byCourseId.set(row.course_id, row.cut_score)
  }
  return byCourseId.size === 0 ? null : { edition: latest.data, byCourseId }
})

export const loadCourseGroups = cache(async (): Promise<{ edition: number; groups: CourseGroup[] } | null> => {
  const [catalog, cutoffs] = await Promise.all([
    supabase.getCourseCatalog({ revalidate: SEO_REVALIDATE_SECONDS }),
    loadEditionCutoffs(),
  ])
  if (!catalog.data) throw new Error(catalog.error || 'Course catalog unavailable')
  if (!cutoffs) return null
  return { edition: cutoffs.edition, groups: groupOffersByCourse(catalog.data, cutoffs.byCourseId, cutoffs.edition) }
})

export async function loadCourseGroupDetail(slug: string): Promise<{ edition: number; group: CourseGroup } | null> {
  const loaded = await loadCourseGroups()
  const found = loaded?.groups.find(group => group.slug === slug)
  if (!loaded || !found) return null

  const ids = found.offers.map(offer => offer.course.id)
  const [history, weights] = await Promise.all([
    supabase.getAmplaCutoffHistory(ids, SEO_REVALIDATE_SECONDS),
    supabase.getWeightsForCourses(ids, SEO_REVALIDATE_SECONDS),
  ])
  if (!history.data) throw new Error(history.error || 'Cut-off history unavailable')
  if (!weights.data) throw new Error(weights.error || 'Weights unavailable')

  const cutoffsByCourse = new Map<number, Record<number, number>>()
  for (const row of history.data) {
    if (row.cut_score <= 0 || row.cut_score > 1000) continue
    const years = cutoffsByCourse.get(row.course_id) ?? {}
    years[row.year] = row.cut_score
    cutoffsByCourse.set(row.course_id, years)
  }

  const weightsByCourse = new Map<number, CourseWeightVector>()
  for (const row of weights.data) {
    // Rows come newest first: keep the first one at or before the edition.
    if (row.year > loaded.edition || weightsByCourse.has(row.course_id)) continue
    weightsByCourse.set(row.course_id, row)
  }

  return {
    edition: loaded.edition,
    group: {
      ...found,
      offers: found.offers.map(offer => ({
        ...offer,
        cutoffs: { ...offer.cutoffs, ...cutoffsByCourse.get(offer.course.id) },
        weights: weightsByCourse.get(offer.course.id) ?? null,
      })),
    },
  }
}
