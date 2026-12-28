/**
 * Supabase Server Client
 * Uses service_role key for backend operations only
 */

import type { CourseSearchItem } from '@/types/course'
import {
  compareCourseAvailability,
  searchCourseCatalog as searchCatalog,
} from '@/lib/course-catalog-search'

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://sisymqzxvuktdcbsbpbp.supabase.co'
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || ''

interface SupabaseResponse<T> {
  data: T | null
  error: string | null
  count?: number
}

export interface CourseSearchFilters {
  query?: string
  course?: string
  institution?: string
  city?: string
  state?: string
}

export interface CourseCoverageRow {
  id: number
  state: string | null
  city: string | null
  university: string | null
}

export interface LatestCutScoreMetadata {
  year: number
  captured_at: string | null
}

type CoverageTable = 'course_weights' | 'cut_scores'

const COURSE_CATALOG_CACHE_MS = 5 * 60 * 1000
const COURSE_CATALOG_PAGE_SIZE = 1000
const COURSE_SEARCH_SELECT = [
  'id',
  'code',
  'name',
  'university',
  'campus',
  'city',
  'state',
  'degree',
  'schedule',
  'oferta_ultima_edicao',
].join(',')
const TEXT_COLLATOR = new Intl.Collator('pt-BR', { sensitivity: 'base' })

function compareText(left: string, right: string): number {
  return TEXT_COLLATOR.compare(left, right)
}

function normalizeSearchTerm(value: string): string {
  return value
    .replace(/[(),%*"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function matchesCourseFilters(
  course: CourseSearchItem,
  filters: CourseSearchFilters,
): boolean {
  const courseTerm = filters.course
    ? normalizeSearchTerm(filters.course).toLocaleLowerCase('pt-BR')
    : ''
  const institutionTerm = filters.institution
    ? normalizeSearchTerm(filters.institution).toLocaleLowerCase('pt-BR')
    : ''
  const cityTerm = filters.city
    ? normalizeSearchTerm(filters.city).toLocaleLowerCase('pt-BR')
    : ''
  const state = filters.state
    ? normalizeSearchTerm(filters.state).toUpperCase()
    : ''

  if (courseTerm && !(course.name || '').toLocaleLowerCase('pt-BR').includes(courseTerm)) {
    return false
  }
  if (
    institutionTerm
    && !(course.university || '').toLocaleLowerCase('pt-BR').includes(institutionTerm)
  ) {
    return false
  }
  if (cityTerm && !(course.city || '').toLocaleLowerCase('pt-BR').includes(cityTerm)) {
    return false
  }
  if (state && (course.state || '').toUpperCase() !== state) {
    return false
  }
  return true
}

function compareInitialCatalog(a: CourseSearchItem, b: CourseSearchItem): number {
  const availability = compareCourseAvailability(a, b)
  if (availability !== 0) return availability

  const aMedicine = a.name === 'Medicina'
  const bMedicine = b.name === 'Medicina'
  if (aMedicine !== bMedicine) return aMedicine ? -1 : 1

  return (
    (aMedicine
      ? compareText(a.university ?? '', b.university ?? '')
      : compareText(a.name, b.name))
    || a.code - b.code
    || a.id - b.id
  )
}

function getCutScoreIdentity(score: CutScore): string {
  const modality = score.modality_code === null
    ? `name:${score.modality_name.trim().toLocaleLowerCase('pt-BR')}`
    : `code:${score.modality_code}`

  return `${score.year}-${modality}`
}

class SupabaseServer {
  private url: string
  private headers: Record<string, string>
  private courseCatalogCache: { data: CourseSearchItem[]; expiresAt: number } | null = null
  private courseCatalogRequest: Promise<SupabaseResponse<CourseSearchItem[]>> | null = null

  constructor() {
    this.url = SUPABASE_URL
    this.headers = {
      'apikey': SUPABASE_SERVICE_KEY,
      'Authorization': `Bearer ${SUPABASE_SERVICE_KEY}`,
      'Content-Type': 'application/json',
    }
  }

  public async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<SupabaseResponse<T>> {
    try {
      const response = await fetch(`${this.url}/rest/v1/${endpoint}`, {
        ...options,
        cache: 'no-store',
        headers: {
          ...this.headers,
          ...options.headers,
        },
      })

      if (!response.ok) {
        const error = await response.text()
        return { data: null, error }
      }

      const text = await response.text()
      const data = text ? JSON.parse(text) : null
      const contentRange = response.headers.get('content-range')
      const total = contentRange?.split('/')[1]
      const parsedCount = total && total !== '*' ? Number.parseInt(total, 10) : undefined
      const count = Number.isFinite(parsedCount) ? parsedCount : undefined

      return { data, error: null, count }
    } catch (error) {
      return { data: null, error: String(error) }
    }
  }

  /** Load every course once and reuse the catalog for complete, normalized search. */
  async getCourseCatalog(): Promise<SupabaseResponse<CourseSearchItem[]>> {
    if (this.courseCatalogCache && this.courseCatalogCache.expiresAt > Date.now()) {
      return {
        data: this.courseCatalogCache.data,
        error: null,
        count: this.courseCatalogCache.data.length,
      }
    }

    if (this.courseCatalogRequest) return this.courseCatalogRequest

    this.courseCatalogRequest = (async () => {
      const getBatch = (offset: number) => {
        const params = new URLSearchParams({
          select: COURSE_SEARCH_SELECT,
          order: 'id.asc',
          limit: String(COURSE_CATALOG_PAGE_SIZE),
          offset: String(offset),
        })
        return this.request<CourseSearchItem[]>(`courses?${params}`)
      }

      const courses: CourseSearchItem[] = []
      const concurrency = 4
      let offset = 0
      let complete = false

      while (!complete && offset < 100_000) {
        const pages = await Promise.all(
          Array.from(
            { length: concurrency },
            (_, index) => getBatch(offset + index * COURSE_CATALOG_PAGE_SIZE),
          ),
        )

        let terminated = false
        for (const page of pages) {
          if (terminated) continue
          if (page.error || !page.data) {
            return { data: null, error: page.error || 'Incomplete catalog' }
          }
          courses.push(...page.data)
          if (page.data.length < COURSE_CATALOG_PAGE_SIZE) {
            terminated = true
            complete = true
          }
        }
        offset += concurrency * COURSE_CATALOG_PAGE_SIZE
      }

      if (!complete) {
        return { data: null, error: 'Course catalog exceeded the safe pagination limit' }
      }

      this.courseCatalogCache = {
        data: courses,
        expiresAt: Date.now() + COURSE_CATALOG_CACHE_MS,
      }
      return { data: courses, error: null, count: courses.length }
    })()

    try {
      return await this.courseCatalogRequest
    } finally {
      this.courseCatalogRequest = null
    }
  }

  /** Search the complete catalog without accent, alias or 1,000-row truncation gaps. */
  async searchCourseCatalog(
    query: string,
    limit = 20,
    offset = 0,
    state?: string
  ): Promise<SupabaseResponse<CourseSearchItem[]>> {
    const catalog = await this.getCourseCatalog()
    if (catalog.error || !catalog.data) return catalog

    const result = searchCatalog(catalog.data, query, limit, offset, state)
    return { data: result.courses, error: null, count: result.total }
  }

  /**
   * Search courses by name, university, or city
   */
  async searchCourses(query: string, limit = 20) {
    return this.searchCoursesRankedPaginated({ query }, limit, 0)
  }

  /**
   * Search courses with exact pagination metadata from the shared catalog.
   *
   * General query matches course, institution or city. Explicit filters are
   * combined with AND and do not imply a modality or any other fallback.
   */
  async searchCoursesPaginated(
    filters: CourseSearchFilters,
    limit = 20,
    offset = 0
  ) {
    const catalog = await this.getCourseCatalog()
    if (catalog.error || !catalog.data) return catalog

    const matches = catalog.data.filter(course => matchesCourseFilters(course, filters))
    matches.sort((a, b) => (
      compareCourseAvailability(a, b)
      || compareText(a.name, b.name)
      || a.code - b.code
      || a.id - b.id
    ))

    return {
      data: matches.slice(offset, offset + limit),
      count: matches.length,
      error: null,
    }
  }

  /**
   * Search with stable relevance pagination.
   *
   * Course names that start with the query are returned before matches found
   * in the middle of a name, institution or city. The two disjoint result
   * groups preserve exact counts and offsets without loading the whole table.
   */
  async searchCoursesRankedPaginated(
    filters: CourseSearchFilters,
    limit = 20,
    offset = 0
  ): Promise<SupabaseResponse<CourseSearchItem[]>> {
    const query = filters.query ? normalizeSearchTerm(filters.query) : ''
    if (!query) {
      return this.searchCoursesPaginated(filters, limit, offset)
    }

    const catalog = await this.getCourseCatalog()
    if (catalog.error || !catalog.data) return catalog

    const normalizedQuery = query.toLocaleLowerCase('pt-BR')
    const matches = catalog.data.filter(course => (
      matchesCourseFilters(course, filters)
      && [course.name, course.university ?? '', course.city ?? ''].some(value => (
        value.toLocaleLowerCase('pt-BR').includes(normalizedQuery)
      ))
    ))

    matches.sort((a, b) => {
      const availability = compareCourseAvailability(a, b)
      if (availability !== 0) return availability

      const aPrefix = a.name.toLocaleLowerCase('pt-BR').startsWith(normalizedQuery)
      const bPrefix = b.name.toLocaleLowerCase('pt-BR').startsWith(normalizedQuery)
      if (aPrefix !== bPrefix) return aPrefix ? -1 : 1

      return compareText(a.name, b.name) || a.code - b.code || a.id - b.id
    })

    return {
      data: matches.slice(offset, offset + limit),
      error: null,
      count: matches.length,
    }
  }

  /**
   * Get all courses with Medicine first for the home's primary audience.
   * Active offers precede discontinued ones within each group.
   */
  async getCourses(limit = 50, offset = 0) {
    const catalog = await this.getCourseCatalog()
    if (catalog.error || !catalog.data) {
      return {
        data: null,
        error: catalog.error || 'Catalog unavailable',
        count: catalog.count,
      }
    }

    const sorted = [...catalog.data].sort(compareInitialCatalog)
    return {
      data: sorted.slice(offset, offset + limit),
      error: null,
      count: sorted.length,
    }
  }

  /**
   * Load the exact Ampla-concorrência references used by result-card previews.
   * The modality id is explicit; callers must not replace a missing row with a
   * different modality.
   */
  async getCoursePreviewCutScores(courseIds: number[], modalityCode = 41) {
    const ids = courseIds.filter(id => Number.isInteger(id) && id > 0)
    if (ids.length === 0) {
      return { data: [] as CutScore[], error: null }
    }

    const params = new URLSearchParams({
      select: 'id,course_id,year,modality_code,modality_name,cut_score,applicants,vacancies,captured_at,partial_scores',
      course_id: `in.(${ids.join(',')})`,
      modality_code: `eq.${modalityCode}`,
      order: 'year.desc,captured_at.desc',
      limit: String(Math.min(ids.length * 12, 1000)),
    })

    return this.request<CutScore[]>(`cut_scores?${params}`)
  }

  /** Load weights for the same editions represented in result-card previews. */
  async getCoursePreviewWeights(courseIds: number[]) {
    const ids = courseIds.filter(id => Number.isInteger(id) && id > 0)
    if (ids.length === 0) {
      return { data: [] as CourseWeights[], error: null }
    }

    const params = new URLSearchParams({
      select: 'id,course_id,year,peso_red,peso_ling,peso_mat,peso_ch,peso_cn,min_red,min_ling,min_mat,min_ch,min_cn,min_enem',
      course_id: `in.(${ids.join(',')})`,
      order: 'year.desc',
      limit: String(Math.min(ids.length * 8, 1000)),
    })

    return this.request<CourseWeights[]>(`course_weights?${params}`)
  }

  /**
   * Count stored rows without downloading the table.
   */
  async countCoverageRows(table: CoverageTable) {
    const params = new URLSearchParams({
      select: 'id',
      limit: '1',
    })

    return this.request<Array<{ id: number }>>(`${table}?${params}`, {
      headers: { 'Prefer': 'count=exact' },
    })
  }

  /**
   * Fetch all course geography fields in API-sized batches. We deliberately
   * avoid `count=exact` here: on the production PostgREST instance that count
   * can exceed the statement timeout even though the paginated rows are fast.
   * Walking until the first short page still produces the exact row total.
   */
  async getCourseCoverageRows(batchSize = 1000) {
    const getBatch = (offset: number) => {
      const params = new URLSearchParams({
        select: 'id,state,city,university',
        order: 'id.asc',
        limit: String(batchSize),
        offset: String(offset),
      })

      return this.request<CourseCoverageRow[]>(`courses?${params}`)
    }

    const rows: CourseCoverageRow[] = []
    const concurrency = 4
    let offset = 0

    while (offset < 100_000) {
      const offsets = Array.from(
        { length: concurrency },
        (_, index) => offset + index * batchSize
      )
      const batches = await Promise.all(offsets.map(getBatch))
      const failedBatch = batches.find(batch => batch.error || !batch.data)

      if (failedBatch) {
        return {
          data: null,
          error: failedBatch.error || 'Incomplete course coverage response',
          count: rows.length,
        }
      }

      for (const batch of batches) {
        const data = batch.data || []
        rows.push(...data)
        if (data.length < batchSize) {
          return { data: rows, error: null, count: rows.length }
        }
      }

      offset += concurrency * batchSize
    }

    return {
      data: null,
      error: 'Course coverage exceeded the safe pagination limit',
      count: rows.length,
    }
  }

  async getLatestCutScoreMetadata() {
    const params = new URLSearchParams({
      select: 'year,captured_at',
      order: 'year.desc,captured_at.desc',
      limit: '1',
    })

    return this.request<LatestCutScoreMetadata[]>(`cut_scores?${params}`)
  }

  getDataApiUrl(): string {
    return `${this.url}/rest/v1`
  }

  /**
   * Get course by SISU code
   */
  async getCourseByCode(code: number) {
    const params = new URLSearchParams({
      code: `eq.${code}`,
    })

    const result = await this.request<Course[]>(`courses?${params}`)
    return {
      data: result.data?.[0] || null,
      error: result.error,
    }
  }

  /**
   * Get course weights for a specific year
   */
  async getCourseWeights(courseId: number, year?: number) {
    const params = new URLSearchParams({
      course_id: `eq.${courseId}`,
      order: 'year.desc',
    })
    if (year) {
      params.set('year', `eq.${year}`)
    }

    return this.request<CourseWeights[]>(`course_weights?${params}`)
  }

  /**
   * Get latest cut scores for a course
   */
  async getLatestCutScores(courseId: number, year?: number) {
    const params = new URLSearchParams({
      course_id: `eq.${courseId}`,
      order: 'captured_at.desc',
    })
    if (year) {
      params.set('year', `eq.${year}`)
    }

    return this.request<CutScore[]>(`cut_scores?${params}`)
  }

  /**
   * Get course by ID
   */
  async getCourseById(id: number) {
    const params = new URLSearchParams({
      id: `eq.${id}`,
    })

    const result = await this.request<Course[]>(`courses?${params}`)
    return {
      data: result.data?.[0] || null,
      error: result.error,
    }
  }

  /**
   * Get full course data by ID with weights and cut scores
   */
  async getFullCourseDataById(id: number) {
    // Get course
    const courseResult = await this.getCourseById(id)
    if (!courseResult.data) {
      return { data: null, error: courseResult.error || 'Course not found' }
    }

    const course = courseResult.data
    const courseId = course.id

    // Get weights and cut scores in parallel
    const [weightsResult, scoresResult] = await Promise.all([
      this.getCourseWeights(courseId),
      this.getLatestCutScores(courseId),
    ])

    // Group cut scores by modality (latest only)
    const latestScores = new Map<string, CutScore>()
    for (const score of scoresResult.data || []) {
      const key = getCutScoreIdentity(score)
      if (!latestScores.has(key)) {
        latestScores.set(key, score)
      }
    }

    return {
      data: {
        ...course,
        weights: weightsResult.data || [],
        cut_scores: Array.from(latestScores.values()),
      },
      error: null,
    }
  }

  /**
   * Get full course data with weights and cut scores
   */
  async getFullCourseData(code: number) {
    // Get course
    const courseResult = await this.getCourseByCode(code)
    if (!courseResult.data) {
      return { data: null, error: courseResult.error || 'Course not found' }
    }

    const course = courseResult.data
    const courseId = course.id

    // Get weights and cut scores in parallel
    const [weightsResult, scoresResult] = await Promise.all([
      this.getCourseWeights(courseId),
      this.getLatestCutScores(courseId),
    ])

    // Group cut scores by modality (latest only)
    const latestScores = new Map<string, CutScore>()
    for (const score of scoresResult.data || []) {
      const key = getCutScoreIdentity(score)
      if (!latestScores.has(key)) {
        latestScores.set(key, score)
      }
    }

    return {
      data: {
        ...course,
        weights: weightsResult.data || [],
        cut_scores: Array.from(latestScores.values()),
      },
      error: null,
    }
  }

  /**
   * First-semester rows of the full edition series. The year tables keep only the
   * second semester of the years that had two selections.
   */
  async getFirstSemesterHistory(courseId: number) {
    const filter = { course_id: `eq.${courseId}`, semestre: 'eq.1' }
    const [scores, weights] = await Promise.all([
      this.request<Array<Omit<CutScore, 'id'>>>(`cut_scores_edicoes?${new URLSearchParams({
        ...filter,
        select: 'course_id,year:ano,semestre,modality_code,modality_name,cut_score,applicants,vacancies,captured_at:coletado_utc',
      })}`),
      this.request<Array<Omit<CourseWeights, 'id'>>>(`course_weights_edicoes?${new URLSearchParams({
        ...filter,
        select: 'course_id,year:ano,semestre,peso_red,peso_ling,peso_mat,peso_ch,peso_cn,min_red,min_ling,min_mat,min_ch,min_cn,min_enem',
      })}`),
    ])

    // The edition tables have no row id, and nothing reads it for these rows.
    return {
      cut_scores: (scores.data || []).map((row): CutScore => ({ ...row, id: 0 })),
      weights: (weights.data || []).map((row): CourseWeights => ({ ...row, id: 0 })),
      error: scores.error || weights.error,
    }
  }

  /**
   * Get approved students for a course
   */
  async getApprovedStudents(courseId: number, page = 1, limit = 50, year?: number) {
    const offset = (page - 1) * limit

    // If no year specified, first find the latest year with data
    if (!year) {
      const latestYearResult = await this.request<ApprovedStudent[]>(
        `approved_students?course_id=eq.${courseId}&select=year&order=year.desc&limit=1`
      )
      if (latestYearResult.data && latestYearResult.data.length > 0) {
        year = latestYearResult.data[0].year
      }
    }

    const params = new URLSearchParams({
      course_id: `eq.${courseId}`,
      order: 'rank.asc',
      limit: String(limit),
      offset: String(offset),
    })

    // Filter by year if we have one
    if (year) {
      params.set('year', `eq.${year}`)
    }

    return this.request<ApprovedStudent[]>(`approved_students?${params}`, {
      headers: { 'Prefer': 'count=exact' },
    })
  }
}

// Types
export interface Course {
  id: number
  code: number
  name: string
  university: string | null
  campus: string | null
  city: string | null
  state: string | null
  degree: string | null
  schedule: string | null
  oferta_ultima_edicao?: boolean | null
  latitude: string | null
  longitude: string | null
  created_at: string
}

export interface CourseWeights {
  id: number
  course_id: number
  year: number
  semestre?: number | null
  peso_red: number | null
  peso_ling: number | null
  peso_mat: number | null
  peso_ch: number | null
  peso_cn: number | null
  min_red: number | null
  min_ling: number | null
  min_mat: number | null
  min_ch: number | null
  min_cn: number | null
  min_enem: number | null
}

export interface CutScore {
  id: number
  course_id: number
  year: number
  semestre?: number | null
  modality_code: number | null
  modality_name: string
  cut_score: number | null
  applicants: number | null
  vacancies: number | null
  captured_at: string | null
  partial_scores?: Array<{ day: string | number; score: number }>
}

export interface FullCourseData extends Course {
  weights: CourseWeights[]
  cut_scores: CutScore[]
}

export interface ApprovedStudent {
  id: number
  course_id: number
  year: number
  modality_code: number
  rank: number
  name: string
  score: number
  bonus: number
  call_number: number
  status: string
}

// Export singleton instance
export const supabase = new SupabaseServer()
