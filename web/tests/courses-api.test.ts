import assert from 'node:assert/strict'
import test from 'node:test'

import { NextRequest } from 'next/server'

import { GET } from '../app/api/courses/route'
import { supabase } from '../lib/supabase'
import type { CourseSearchItem, CourseSearchResponse } from '../types/course'

const UFRN_COURSE: CourseSearchItem = {
  id: 2076,
  code: 685,
  name: 'Medicina',
  university: 'Universidade Federal do Rio Grande do Norte',
  campus: 'Centro de Ciências da Saúde',
  city: 'Natal',
  state: 'RN',
  degree: 'Bacharelado',
  schedule: 'Integral',
}

const UFMA_COURSE: CourseSearchItem = {
  ...UFRN_COURSE,
  id: 9999,
  code: 9999,
  university: 'Universidade Federal do Maranhão',
  city: 'São Luís',
  state: 'MA',
}

const BIOMEDICINE_COURSE: CourseSearchItem = {
  ...UFRN_COURSE,
  id: 3000,
  code: 3000,
  name: 'Biomedicina',
  university: 'Universidade Federal de Pernambuco',
  city: 'Recife',
  state: 'PE',
}

test('busca ranqueada prioriza nomes iniciados pelo termo antes de Biomedicina', async context => {
  context.mock.method(supabase, 'getCourseCatalog', async () => ({
    data: [BIOMEDICINE_COURSE, UFRN_COURSE],
    error: null,
    count: 2,
  }))

  const result = await supabase.searchCoursesRankedPaginated({ query: 'medicina' }, 2, 0)

  assert.equal(result.error, null)
  assert.equal(result.count, 2)
  assert.deepEqual(result.data?.map(course => course.name), ['Medicina', 'Biomedicina'])
})

test('busca ranqueada mantém descontinuados depois dos ativos', async context => {
  const discontinued = {
    ...UFRN_COURSE,
    id: 4000,
    code: 4000,
    name: 'Medicina',
    university: 'Universidade Antiga',
    oferta_ultima_edicao: false,
  }
  context.mock.method(supabase, 'getCourseCatalog', async () => ({
    data: [discontinued, BIOMEDICINE_COURSE, UFRN_COURSE],
    error: null,
    count: 3,
  }))

  const result = await supabase.searchCoursesRankedPaginated({ query: 'medicina' }, 10, 0)

  assert.deepEqual(result.data?.map(course => course.id), [UFRN_COURSE.id, BIOMEDICINE_COURSE.id, 4000])
})

test('catálogo inicial coloca Medicina primeiro sem quebrar a paginação', async context => {
  const discontinuedMedicine = {
    ...UFRN_COURSE,
    id: 4000,
    code: 4000,
    university: 'Universidade Antiga',
    oferta_ultima_edicao: false,
  }
  const discontinuedOther = {
    ...BIOMEDICINE_COURSE,
    id: 4001,
    code: 4001,
    name: 'Zootecnia',
    oferta_ultima_edicao: false,
  }
  context.mock.method(supabase, 'getCourseCatalog', async () => ({
    data: [discontinuedOther, discontinuedMedicine, BIOMEDICINE_COURSE, UFRN_COURSE],
    error: null,
    count: 4,
  }))

  const firstPage = await supabase.getCourses(2, 0)
  assert.equal(firstPage.error, null)
  assert.equal(firstPage.count, 4)
  assert.deepEqual(firstPage.data?.map(course => course.name), ['Medicina', 'Biomedicina'])

  const secondPage = await supabase.getCourses(2, 2)
  assert.equal(secondPage.error, null)
  assert.equal(secondPage.count, 4)
  assert.deepEqual(secondPage.data?.map(course => course.id), [4000, 4001])
  assert.equal(secondPage.data?.[0]?.oferta_ultima_edicao, false)
})

test('GET /api/courses expõe siglas do catálogo institucional', async context => {
  context.mock.method(supabase, 'searchCoursesPaginated', async () => ({
    data: [UFRN_COURSE, UFMA_COURSE],
    error: null,
    count: 2,
  }))
  context.mock.method(supabase, 'getCoursePreviewCutScores', async () => ({
    data: [],
    error: null,
  }))
  context.mock.method(supabase, 'getCoursePreviewWeights', async () => ({
    data: [],
    error: null,
  }))

  const request = new NextRequest(
    'http://localhost/api/courses?institution=Universidade%20Federal&limit=10'
  )
  const response = await GET(request)
  const body = await response.json() as CourseSearchResponse

  assert.equal(response.status, 200)
  assert.equal(body.courses[0]?.universityAcronym, 'UFRN')
  assert.notEqual(body.courses[0]?.universityAcronym, 'UFRGN')
  assert.equal(body.courses[1]?.universityAcronym, 'UFMA')
})

test('GET /api/courses devolve os pesos por área para calcular a nota do visitante', async context => {
  context.mock.method(supabase, 'searchCoursesPaginated', async () => ({
    data: [UFRN_COURSE],
    error: null,
    count: 1,
  }))
  context.mock.method(supabase, 'getCoursePreviewCutScores', async () => ({
    data: [{
      course_id: UFRN_COURSE.id,
      year: 2026,
      modality_id: 41,
      cut_score: 794.37,
      captured_at: '2026-11-15T00:00:00.000Z',
    }],
    error: null,
  }))
  context.mock.method(supabase, 'getCoursePreviewWeights', async () => ({
    data: [{
      course_id: UFRN_COURSE.id,
      year: 2026,
      peso_red: 1.5,
      peso_ling: 1.5,
      peso_ch: 1.5,
      peso_cn: 3,
      peso_mat: 1,
    }],
    error: null,
  }))

  const request = new NextRequest(
    'http://localhost/api/courses?institution=Universidade%20Federal&limit=10'
  )
  const response = await GET(request)
  const body = await response.json() as CourseSearchResponse

  assert.equal(response.status, 200)
  assert.deepEqual(body.courses[0]?.weights, {
    peso_red: 1.5,
    peso_ling: 1.5,
    peso_ch: 1.5,
    peso_cn: 3,
    peso_mat: 1,
  })
})

test('GET /api/courses encontra ofertas ao buscar pela sigla UFMA', async context => {
  context.mock.method(supabase, 'searchCourseCatalog', async (query: string) => {
    assert.equal(query, 'UFMA')
    return {
      data: [UFMA_COURSE],
      error: null,
      count: 1,
    }
  })
  context.mock.method(supabase, 'getCoursePreviewCutScores', async () => ({
    data: [],
    error: null,
  }))
  context.mock.method(supabase, 'getCoursePreviewWeights', async () => ({
    data: [],
    error: null,
  }))

  const request = new NextRequest('http://localhost/api/courses?q=UFMA&limit=30')
  const response = await GET(request)
  const body = await response.json() as CourseSearchResponse

  assert.equal(response.status, 200)
  assert.equal(body.query, 'UFMA')
  assert.equal(body.total, 1)
  assert.equal(body.courses[0]?.universityAcronym, 'UFMA')
  assert.equal(body.courses[0]?.university, 'Universidade Federal do Maranhão')
})

test('busca por texto respeita o filtro de estado', async context => {
  context.mock.method(supabase, 'getCourseCatalog', async () => ({
    data: [UFRN_COURSE, UFMA_COURSE],
    error: null,
  }))

  const result = await supabase.searchCourseCatalog('medicina', 20, 0, 'MA')

  assert.equal(result.error, null)
  assert.equal(result.count, 1)
  assert.deepEqual(result.data?.map(course => course.state), ['MA'])
})


const UFJF = 'Universidade Federal de Juiz de Fora'

function catalogCourse(
  id: number,
  code: number,
  name: string,
  oferta: boolean | null = true,
): CourseSearchItem {
  return {
    id,
    code,
    name,
    university: UFJF,
    campus: 'Campus',
    city: 'Juiz de Fora',
    state: 'MG',
    degree: 'Bacharelado',
    schedule: 'Integral',
    oferta_ultima_edicao: oferta,
  }
}

test('GET /api/courses pagina enfermagem UFJF com ativos primeiro', async context => {
  context.mock.method(supabase, 'getCourseCatalog', async () => ({
    data: [
      catalogCourse(1, 8105, 'ABI - Enfermagem', false),
      catalogCourse(2, 2126, 'Enfermagem', true),
    ],
    error: null,
    count: 2,
  }))
  context.mock.method(supabase, 'getCoursePreviewCutScores', async () => ({ data: [], error: null }))
  context.mock.method(supabase, 'getCoursePreviewWeights', async () => ({ data: [], error: null }))

  const firstResponse = await GET(new NextRequest(
    'http://localhost/api/courses?q=enfermagem%20ufjf&limit=1&offset=0',
  ))
  const first = await firstResponse.json() as CourseSearchResponse
  assert.equal(firstResponse.status, 200)
  assert.equal(first.courses[0]?.code, 2126)
  assert.equal(first.total, 2)
  assert.equal(first.pagination.returned, 1)
  assert.equal(first.pagination.hasNextPage, true)

  const secondResponse = await GET(new NextRequest(
    'http://localhost/api/courses?q=enfermagem%20ufjf&limit=1&offset=1',
  ))
  const second = await secondResponse.json() as CourseSearchResponse
  assert.equal(secondResponse.status, 200)
  assert.equal(second.courses[0]?.code, 8105)
  assert.equal(second.total, 2)
  assert.equal(second.pagination.returned, 1)
  assert.equal(second.pagination.hasNextPage, false)
})

test('GET /api/courses respeita limit máximo e page antes de offset', async context => {
  const catalog = Array.from({ length: 3 }, (_, index) => (
    catalogCourse(index + 1, index + 1, `Curso ${index + 1}`)
  ))
  context.mock.method(supabase, 'getCourseCatalog', async () => ({
    data: catalog,
    error: null,
    count: catalog.length,
  }))
  context.mock.method(supabase, 'getCoursePreviewCutScores', async () => ({ data: [], error: null }))
  context.mock.method(supabase, 'getCoursePreviewWeights', async () => ({ data: [], error: null }))

  const capped = await GET(new NextRequest('http://localhost/api/courses?limit=500'))
  const cappedBody = await capped.json() as CourseSearchResponse
  assert.equal(cappedBody.limit, 100)

  const paged = await GET(new NextRequest('http://localhost/api/courses?limit=1&page=2&offset=99'))
  const pagedBody = await paged.json() as CourseSearchResponse
  assert.equal(pagedBody.offset, 1)
  assert.equal(pagedBody.pagination.page, 2)
  assert.equal(pagedBody.courses[0]?.code, 2)
})

function clearCatalogCache() {
  const internal = supabase as unknown as {
    courseCatalogCache: unknown
    courseCatalogRequest: unknown
  }
  internal.courseCatalogCache = null
  internal.courseCatalogRequest = null
}

function catalogEndpoint(endpoint: string): {
  offset: number
  select: string
  order: string
} {
  const params = new URLSearchParams(endpoint.split('?')[1])
  return {
    offset: Number(params.get('offset')),
    select: params.get('select') ?? '',
    order: params.get('order') ?? '',
  }
}

test('catálogo carrega em lotes concorrentes com a coluna de oferta e cacheia', async context => {
  clearCatalogCache()
  const rows = Array.from({ length: 1_200 }, (_, index) => (
    catalogCourse(index + 1, index + 1, `Curso ${index + 1}`)
  ))
  const endpoints: Array<{ offset: number; select: string; order: string }> = []
  context.mock.method(supabase, 'request', async (endpoint: string) => {
    const info = catalogEndpoint(endpoint)
    endpoints.push(info)
    return {
      data: rows.slice(info.offset, info.offset + 1_000),
      error: null,
    }
  })

  try {
    const first = await supabase.getCourseCatalog()
    assert.equal(first.error, null)
    assert.equal(first.data?.length, 1_200)
    assert.equal(first.count, 1_200)
    assert.equal(endpoints.length, 4)
    assert.ok(endpoints.every(item => item.select.includes('oferta_ultima_edicao')))
    assert.ok(endpoints.every(item => item.order === 'id.asc'))
    assert.deepEqual(endpoints.map(item => item.offset), [0, 1_000, 2_000, 3_000])

    const second = await supabase.getCourseCatalog()
    assert.equal(second.data?.length, 1_200)
    assert.equal(endpoints.length, 4)
  } finally {
    clearCatalogCache()
  }
})

test('consultas simultâneas compartilham uma única carga do catálogo', async context => {
  clearCatalogCache()
  const rows = Array.from({ length: 50 }, (_, index) => (
    catalogCourse(index + 1, index + 1, `Curso ${index + 1}`)
  ))
  let calls = 0
  context.mock.method(supabase, 'request', async (endpoint: string) => {
    calls += 1
    const info = catalogEndpoint(endpoint)
    return {
      data: info.offset === 0 ? rows : [],
      error: null,
    }
  })

  try {
    const [first, second] = await Promise.all([
      supabase.getCourseCatalog(),
      supabase.getCourseCatalog(),
    ])
    assert.equal(first.error, null)
    assert.equal(second.error, null)
    assert.equal(first.data?.length, 50)
    assert.equal(second.data?.length, 50)
    assert.equal(calls, 4)
  } finally {
    clearCatalogCache()
  }
})

test('página necessária com erro não publica cache parcial do catálogo', async context => {
  clearCatalogCache()
  const rows = Array.from({ length: 3 }, (_, index) => (
    catalogCourse(index + 1, index + 1, `Curso ${index + 1}`)
  ))
  let fail = true
  context.mock.method(supabase, 'request', async (endpoint: string) => {
    const info = catalogEndpoint(endpoint)
    if (fail && info.offset === 0) {
      return { data: null, error: 'database timeout' }
    }
    return {
      data: info.offset === 0 ? rows : [],
      error: null,
    }
  })

  try {
    const failed = await supabase.getCourseCatalog()
    assert.equal(failed.data, null)
    assert.equal(failed.error, 'database timeout')
    assert.equal(
      (supabase as unknown as { courseCatalogCache: unknown }).courseCatalogCache,
      null,
    )

    fail = false
    const loaded = await supabase.getCourseCatalog()
    assert.equal(loaded.error, null)
    assert.equal(loaded.data?.length, 3)
  } finally {
    clearCatalogCache()
  }
})
