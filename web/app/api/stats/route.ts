import { NextResponse } from 'next/server'

import {
  buildDashboardStats,
  buildTrending,
  type DashboardEventRow,
  type DashboardScoreRow,
  type DashboardStats,
} from '@/lib/dashboard-stats'
import { supabase } from '@/lib/supabase'
import { createTtlCache } from '@/lib/ttl-cache'

export const dynamic = 'force-dynamic'

const AMPLA = 'eq.41'
const PAGE_SIZE = 1000
// About 7,000 offers publish ampla applicants in one edition; the cap only stops a runaway loop.
const MAX_PAGES = 30
const EDITIONS_TO_PROBE = 6
const TRENDING_DAYS = 30
const CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=600'

type StatsResult = { status: number; body: DashboardStats | { error: string }; partial?: boolean }

// The official rankings only change on a data sync, but the simulated-course
// trend moves during the day. Five minutes keeps it useful without hammering the API.
const statsCache = createTtlCache<string, StatsResult>({
  ttlMs: 5 * 60_000,
  maxEntries: 1,
  // An answer without the students' part is served once, then measured again.
  shouldKeep: result => result.status === 200 && !result.partial,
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

/**
 * Result events of the current and previous trending windows, newest first. Null
 * when they cannot be read, so the official numbers are still served.
 */
async function recentEvents(now: Date): Promise<DashboardEventRow[] | null> {
  const since = new Date(now.getTime() - 2 * TRENDING_DAYS * 24 * 60 * 60_000).toISOString()
  const rows: DashboardEventRow[] = []
  // shortcut: reads at most 30,000 events, so in a busier month the ranking covers fewer
  // days than it says; move the count to an SQL function when a month passes that.
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await supabase.request<DashboardEventRow[]>(`funnel_events?${new URLSearchParams({
      select: 'event,session_id,course_code,created_at',
      event: 'in.(result_view,result_pass,result_gap)',
      course_code: 'not.is.null',
      created_at: `gte.${since}`,
      order: 'id.desc',
      limit: String(PAGE_SIZE),
      offset: String(page * PAGE_SIZE),
    })}`)
    if (result.error || !result.data) {
      console.error('Dashboard events query failed:', result.error || 'Incomplete rows')
      return null
    }
    rows.push(...result.data)
    if (result.data.length < PAGE_SIZE) break
  }
  return rows
}

async function measureStats(): Promise<StatsResult> {
  const applicantsPage = (page: number) => (
    { order: 'id.asc', limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) }
  )
  const now = new Date()
  const [catalog, applicants, events] = await Promise.all([
    supabase.getCourseCatalog(),
    latestEditionRows('applicants', applicantsPage(0)),
    recentEvents(now),
  ])
  const error = catalog.error || applicants.error
  if (error || !catalog.data) return failed(error || 'Course catalog unavailable')

  // Choose the edition from applicants, then measure the cutoffs of that same
  // edition. Without that, the home showed applicants from 2025 next to cutoffs
  // from 2026. If no edition published applicants, fall back to the latest cuts.
  let cutoffs: Awaited<ReturnType<typeof latestEditionRows>>
  if (applicants.edition !== null) {
    const result = await scoreRows('cut_score', applicants.edition, { order: 'cut_score.desc', limit: '10' })
    cutoffs = result.error || !result.data
      ? { edition: null, rows: [], error: result.error || 'Incomplete rows' }
      : { edition: applicants.edition, rows: result.data, error: null }
  } else {
    cutoffs = await latestEditionRows('cut_score', { order: 'cut_score.desc', limit: '10' })
  }
  if (cutoffs.error) return failed(cutoffs.error)

  for (let page = 1; applicants.rows.length === page * PAGE_SIZE; page += 1) {
    if (page === MAX_PAGES || applicants.edition === null) {
      return failed('Applicant rows exceeded the safe pagination limit')
    }
    const result = await scoreRows('applicants', applicants.edition, applicantsPage(page))
    if (result.error || !result.data) return failed(result.error || 'Incomplete applicant rows')
    applicants.rows.push(...result.data)
  }

  const trending = events && buildTrending(catalog.data, events, TRENDING_DAYS, now)
  return {
    status: 200,
    body: buildDashboardStats(catalog.data, applicants, cutoffs, trending, now),
    partial: events === null,
  }
}

/**
 * GET /api/stats
 *
 * Aggregated numbers for the app's home dashboard: what students simulated in
 * the last days, then the most chosen courses, most disputed offers and highest
 * cut scores of the SISU, all in ampla concorrência.
 */
export async function GET(): Promise<NextResponse> {
  const result = await statsCache.get('stats', measureStats)
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { 'Cache-Control': result.status === 200 ? CACHE_CONTROL : 'no-store' },
  })
}
