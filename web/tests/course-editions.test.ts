import assert from 'node:assert/strict'
import test from 'node:test'

import { NextRequest } from 'next/server'

import { GET } from '../app/api/courses/[code]/route'
import { withMissingEditions } from '../lib/course-editions'
import { supabase } from '../lib/supabase'

test('acrescenta só as edições que a tabela por ano não tem, da mais nova para a mais antiga', () => {
  const yearRows = [
    { year: 2023, semestre: 2, modality_code: 41 },
    { year: 2023, semestre: 1, modality_code: 99 }, // modalidade que só existiu no 1º semestre
    { year: 2026, semestre: null, modality_code: 41 }, // linha antiga, sem semestre: é o 1º
  ]
  const editionRows = [
    { year: 2023, semestre: 1, modality_code: 41 },
    { year: 2023, semestre: 1, modality_code: 99 },
    { year: 2026, semestre: 1, modality_code: 41 },
  ]

  const merged = withMissingEditions(yearRows, editionRows, row => row.modality_code)

  assert.deepEqual(
    merged.map(row => `${row.year}/${row.semestre ?? 'sem'}:${row.modality_code}`),
    ['2026/sem:41', '2023/2:41', '2023/1:99', '2023/1:41']
  )
})

test('a rota do curso devolve os dois semestres, cada um com os pesos da própria edição', async context => {
  const weights = (year: number, semestre: number, peso_mat: number) => ({
    course_id: 7, year, semestre, peso_red: 1, peso_ling: 1, peso_mat, peso_ch: 1, peso_cn: 1,
    min_red: null, min_ling: null, min_mat: null, min_ch: null, min_cn: null, min_enem: null,
  })
  const cut = (
    year: number,
    semestre: number,
    cut_score: number,
    modality_code = 41,
    modality_name = 'Ampla concorrência',
  ) => ({
    course_id: 7, year, semestre, modality_code, modality_name,
    cut_score, applicants: null, vacancies: 10, captured_at: '2026-11-15T13:47:00Z',
  })
  const l1Name = 'Candidatos com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
  const tables: Record<string, unknown[]> = {
    courses: [{ id: 7, code: 136, name: 'Direito' }],
    course_weights: [{ id: 1, ...weights(2026, 1, 1) }, { id: 2, ...weights(2023, 2, 2) }],
    cut_scores: [{ id: 1, ...cut(2026, 1, 700) }, { id: 2, ...cut(2023, 2, 650) }],
    cut_scores_edicoes: [cut(2026, 1, 700), cut(2023, 1, 680), cut(2023, 1, 640, 249, l1Name)],
    course_weights_edicoes: [weights(2026, 1, 1), weights(2023, 1, 3)],
  }
  context.mock.method(supabase, 'request', async (endpoint: string) => {
    const [table, query] = endpoint.split('?')
    if (table.endsWith('_edicoes')) {
      assert.equal(new URLSearchParams(query).get('semestre'), 'eq.1')
    }
    return { data: tables[table], error: null }
  })

  const response = await GET(
    new NextRequest('http://localhost/api/courses/136'),
    { params: Promise.resolve({ code: '136' }) }
  )
  const body = await response.json()

  assert.equal(response.status, 200)
  assert.deepEqual(
    body.cut_scores.map((edition: { year: number; semester: number; modalities: Array<{ cut_score: number }> }) => (
      `${edition.year}/${edition.semester}=${edition.modalities[0].cut_score}`
    )),
    ['2026/1=700', '2023/2=650', '2023/1=680']
  )
  assert.deepEqual(
    body.weights_history.map((item: { year: number; semester: number; pesos: { matematica: number } }) => (
      `${item.year}/${item.semester}:${item.pesos.matematica}`
    )),
    ['2026/1:1', '2023/2:2', '2023/1:3']
  )
  // `references` continua com uma entrada por ano e modalidade.
  assert.deepEqual(
    body.references.map((reference: { edition: number; semester: number }) => `${reference.edition}/${reference.semester}`),
    ['2026/1', '2023/2']
  )
  assert.equal(body.cut_scores[2].modalities[0].reference.semester, 1)
  const historical = body.cut_scores[2].modalities.find(
    (modality: { code: number }) => modality.code === 249,
  )
  assert.ok(historical)
  assert.equal(historical.modality_name, l1Name)
  assert.equal(historical.reference.modalityId, '249')
  assert.equal(historical.reference.semester, 1)
})
