import type { MetadataRoute } from 'next'

import {
  COURSE_AGGREGATE_PATH,
  WAITLIST_PATH,
  WHERE_PASS_PATH,
  WHERE_PASS_SCORES,
  courseAggregatePath,
  eligibleGroups,
} from '@/lib/course-aggregate'
import { loadCourseCatalog, loadCourseGroups, loadMedicineOffers } from '@/lib/course-page-data'
import { coursePath, groupCoursesByUniversity } from '@/lib/course-seo'
import { MEDICINE_HUB_PATH, groupMedicineByUniversity, medicineUniversityPath } from '@/lib/medicine-seo'

const SITE_URL = 'https://xtrisisu.com'

// Generated on demand so the course list never depends on the build reaching the database.
export const dynamic = 'force-dynamic'

const corePages: MetadataRoute.Sitemap = [
  { url: `${SITE_URL}/`, changeFrequency: 'daily', priority: 1 },
  { url: `${SITE_URL}${MEDICINE_HUB_PATH}`, changeFrequency: 'daily', priority: 0.9 },
  { url: `${SITE_URL}${WAITLIST_PATH}`, changeFrequency: 'monthly', priority: 0.7 },
  { url: `${SITE_URL}${WHERE_PASS_PATH}`, changeFrequency: 'weekly', priority: 0.7 },
  ...WHERE_PASS_SCORES.map(score => ({
    url: `${SITE_URL}${WHERE_PASS_PATH}/${score}`,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  })),
  { url: `${SITE_URL}${COURSE_AGGREGATE_PATH}`, changeFrequency: 'weekly', priority: 0.8 },
  { url: `${SITE_URL}/politica-de-privacidade`, changeFrequency: 'yearly', priority: 0.3 },
]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  try {
    const courses = await loadCourseCatalog()
    const medicine = await loadMedicineOffers().catch(() => [])
    const aggregates = eligibleGroups((await loadCourseGroups().catch(() => null))?.groups ?? [])

    return [
      ...corePages,
      ...groupMedicineByUniversity(medicine).map(university => ({
        url: `${SITE_URL}${medicineUniversityPath(university.slug)}`,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      })),
      ...aggregates.map(group => ({
        url: `${SITE_URL}${courseAggregatePath(group.slug)}`,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      })),
      { url: `${SITE_URL}/universidades`, changeFrequency: 'weekly', priority: 0.8 },
      ...groupCoursesByUniversity(courses).map(university => ({
        url: `${SITE_URL}/universidade/${university.slug}`,
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      })),
      ...courses.map(course => ({
        url: `${SITE_URL}${coursePath(course)}`,
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      })),
    ]
  } catch {
    return corePages
  }
}
