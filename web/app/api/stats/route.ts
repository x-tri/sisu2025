import { NextResponse } from 'next/server'

import { buildDashboardStats, type DashboardScoreRow, type DashboardStats } from '@/lib/dashboard-stats'
import { supabase } from '@/lib/supabase'
import { createTtlCache } from '@/lib/ttl-cache'

export const dynamic = 'force-dynamic'

const AMPLA = 'eq.41'
const PAGE_SIZE = 1000
// About 7,000 offers publish ampla applicants in one edition; the cap only stops a runaway loop.
const MAX_PAGES = 30
const EDITIONS_TO_PROBE = 6
const CACHE_CONTROL = 'public, s-maxage=3600, stale-while-revalidate=86400'

type StatsResult = { status: number; body: DashboardStats | { error: string } }

// The rankings only change on a data sync, and measuring them reads about ten pages.
const statsCache = createTtlCache<string, StatsResult>({
  ttlMs: 6 * 60 * 60_000,
  maxEntries: 1,
  shouldKeep: result => result.status === 200,
})

const failed = (error: string): StatsResult => {
  console.error('Dashboard stats query failed:', error)
  return { status: 502, body: { error: 'Unable to measure dashboard stats' } }
}

type Column = 'applicants' | 'cut_score'

const scoreRows = (column: Column, edition: number, page: Record<string, string>) => (
  supabase.request<DashboardScoreRow[]>(`cut_scores?${new URLSearchParams({
    select: `course_id,${column},vacancies`,
    year: `eq.${edition}`,
    modality_code: AMPLA,
    [column]: 'gt.0',
    ...page,
  })}`)
)

/**
 * First page of the latest edition that has a positive value in `column`.
 * Editions are probed one by one because each probe uses the year index, while
 * sorting every ampla row by year takes over a second.
 */
async function latestEditionRows(column: Column, page: Record<string, string>) {
  // An edition is named after the year it starts classes, so data can be a year ahead.
  const newest = new Date().getFullYear() + 1
  for (let edition = newest; edition > newest - EDITIONS_TO_PROBE; edition -= 1) {
    const result = await scoreRows(column, edition, page)
    if (result.error || !result.data) return { edition: null, rows: [], error: result.error || 'Incomplete rows' }
    if (result.data.length > 0) return { edition, rows: result.data, error: null }
  }
  return { edition: null, rows: [], error: null }
}

async function measureStats(): Promise<StatsResult> {
  const applicantsPage = (page: number) => (
    { order: 'id.asc', limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) }
  )
  const [catalog, applicants, cutoffs] = await Promise.all([
    supabase.getCourseCatalog(),
    latestEditionRows('applicants', applicantsPage(0)),
    latestEditionRows('cut_score', { order: 'cut_score.desc', limit: '10' }),
  ])
  const error = catalog.error || applicants.error || cutoffs.error
  if (error || !catalog.data) return failed(error || 'Course catalog unavailable')

  for (let page = 1; applicants.rows.length === page * PAGE_SIZE; page += 1) {
    if (page === MAX_PAGES || applicants.edition === null) {
      return failed('Applicant rows exceeded the safe pagination limit')
    }
    const result = await scoreRows('applicants', applicants.edition, applicantsPage(page))
    if (result.error || !result.data) return failed(result.error || 'Incomplete applicant rows')
    applicants.rows.push(...result.data)
  }

  return { status: 200, body: buildDashboardStats(catalog.data, applicants, cutoffs) }
}

/**
 * GET /api/stats
 *
 * Aggregated rankings for the app's home dashboard: most chosen courses, most
 * disputed offers and highest cut scores, all in ampla concorrência.
 */
export async function GET(): Promise<NextResponse> {
  const result = await statsCache.get('stats', measureStats)
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': result.status === 200 ? CACHE_CONTROL : 'no-store' },
  })
}
