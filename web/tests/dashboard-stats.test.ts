import assert from 'node:assert/strict'
import test from 'node:test'

import { buildDashboardStats, buildTrending } from '../lib/dashboard-stats'
import type { CourseSearchItem } from '../types/course'

const course = (id: number, name: string, university: string, state: string): CourseSearchItem => ({
  id, code: id * 10, name, university, campus: null, city: null, state, degree: null, schedule: null,
})

test('monta os rankings do dashboard na mesma edição, a partir das linhas de ampla concorrência', () => {
  const catalog = [
    course(1, 'Medicina', 'Universidade Federal de Minas Gerais', 'MG'),
    course(2, 'Medicina', 'Universidade Federal do Rio de Janeiro', 'RJ'),
    course(3, 'Direito', 'Universidade Federal de Minas Gerais', 'MG'),
    course(4, 'Música', 'universidade federal de minas gerais ', 'mg'), // mesma instituição e estado
  ]

  const stats = buildDashboardStats(
    catalog,
    {
      edition: 2025,
      rows: [
        { course_id: 1, applicants: 100, vacancies: 10 },
        { course_id: 2, applicants: 50, vacancies: 5 },
        { course_id: 3, applicants: 120, vacancies: 40 },
        { course_id: 4, applicants: 0, vacancies: 8 },    // sem inscritos: fica fora
        { course_id: 99, applicants: 999, vacancies: 1 }, // curso fora do catálogo: fica fora
      ],
    },
    {
      edition: 2025,
      rows: [
        { course_id: 2, cut_score: 833.86, vacancies: 96 },
        { course_id: 3, cut_score: 0, vacancies: 40 },    // zero é "sem dado"
        { course_id: 1, cut_score: 812.48, vacancies: 160 },
      ],
    },
    null,
    new Date('2026-12-13T12:00:00Z'),
    [1, 2, 3, 4],
  )

  assert.deepEqual(stats.totals, { courses: 4, institutions: 2, states: 2, applications: 270, edition: 2025 })
  assert.deepEqual(stats.mostChosen, {
    edition: 2025,
    courses: [
      { name: 'Medicina', applicants: 150, offers: 2 },
      { name: 'Direito', applicants: 120, offers: 1 },
    ],
  })
  assert.deepEqual(
    stats.mostDisputed.offers.map(offer => [offer.code, offer.universityAcronym, offer.applicants, offer.vacancies]),
    [[30, 'UFMG', 120, 40], [10, 'UFMG', 100, 10], [20, 'UFRJ', 50, 5]],
  )
  assert.deepEqual(stats.highestCutoffs.edition, 2025)
  assert.deepEqual(stats.highestCutoffs.offers.map(offer => [offer.code, offer.cutoff]), [[20, 833.86], [10, 812.48]])
})

test('não mistura os cortes de uma edição diferente da dos inscritos', () => {
  const catalog = [course(1, 'Medicina', 'Universidade Federal de Minas Gerais', 'MG')]
  const stats = buildDashboardStats(
    catalog,
    { edition: 2025, rows: [{ course_id: 1, applicants: 100, vacancies: 10 }] },
    { edition: 2026, rows: [{ course_id: 1, cut_score: 800, vacancies: 10 }] },
    null,
    new Date('2026-12-13T12:00:00Z'),
  )

  assert.equal(stats.totals.edition, 2025)
  assert.equal(stats.highestCutoffs.edition, 2025)
  assert.deepEqual(stats.highestCutoffs.offers, [])
})

test('conta um aluno por curso simulado, mede a probabilidade de aprovação e compara com a janela anterior', () => {
  const catalog = [
    course(1, 'Medicina', 'Universidade Federal de Minas Gerais', 'MG'),
    course(2, 'Medicina ', 'Universidade Federal do Rio de Janeiro', 'RJ'), // mesmo curso, outra oferta
    course(3, 'Direito', 'Universidade Federal de Minas Gerais', 'MG'),
  ]
  const now = new Date('2026-12-13T12:00:00Z')
  const view = (student: number, code: number | null, event = 'result_view') => (
    { event, session_id: `aluno-${student}`, course_code: code, created_at: '2026-12-13T11:00:00Z' }
  )
  const previous = (student: number, code: number) => ({
    event: 'result_view',
    session_id: `anterior-${student}`,
    course_code: code,
    created_at: '2026-10-20T11:00:00Z',
  })
  // 40 alunos: todos simulam Medicina (o aluno 0 em duas ofertas), 10 também Direito.
  const events = [
    ...Array.from({ length: 40 }, (_, student) => view(student, 10)),
    view(0, 20),
    ...Array.from({ length: 10 }, (_, student) => view(student, 30)),
    view(1, 999),                 // curso fora do catálogo: fica fora
    view(2, null),                // sem curso: fica fora
    view(3, 10, 'result_pass'),
    view(4, 10, 'result_gap'),
    view(5, 30, 'result_gap'),
    view(6, 30, 'result_gap'),
    // Janela anterior: 10 alunos em Medicina e 5 em Direito.
    ...Array.from({ length: 10 }, (_, student) => previous(student, 10)),
    ...Array.from({ length: 5 }, (_, student) => previous(student, 30)),
  ]

  assert.deepEqual(buildTrending(catalog, events, 30, now), {
    days: 1,
    previousDays: 30,
    since: '2026-12-13T11:00:00.000Z',
    students: 40,
    simulations: 51,
    approvalProbability: 0.25,
    passRate: 0.25,
    verdicts: 4,
    courses: [
      { name: 'Medicina', students: 40, share: 1, previousStudents: 10, delta: 30 },
      { name: 'Direito', students: 10, share: 0.25, previousStudents: 5, delta: 5 },
    ],
  })
  // Poucos alunos não fazem um ranking.
  assert.equal(buildTrending(catalog, events.slice(0, 29), 30, now), null)
})

test('ordena o Em alta pela variação de alunos, não só pelo volume atual', () => {
  const catalog = [
    course(1, 'Alfa', 'Universidade Federal de Minas Gerais', 'MG'),
    course(2, 'Beta', 'Universidade Federal de Minas Gerais', 'MG'),
    course(3, 'Gama', 'Universidade Federal de Minas Gerais', 'MG'),
  ]
  const now = new Date('2026-12-13T12:00:00Z')
  const event = (student: number, code: number, createdAt: string) => (
    { event: 'result_view', session_id: `aluno-${student}`, course_code: code, created_at: createdAt }
  )
  const events = [
    // Todos têm 10 alunos agora; Gama e Alfa cresceram, Beta não.
    ...Array.from({ length: 10 }, (_, i) => event(i, 10, '2026-12-13T11:00:00Z')),
    ...Array.from({ length: 10 }, (_, i) => event(100 + i, 20, '2026-12-13T11:00:00Z')),
    ...Array.from({ length: 10 }, (_, i) => event(200 + i, 30, '2026-12-13T11:00:00Z')),
    ...Array.from({ length: 10 }, (_, i) => ({ ...event(1000 + i, 20, '2026-10-20T11:00:00Z') })),
    ...Array.from({ length: 5 }, (_, i) => ({ ...event(2000 + i, 30, '2026-10-20T11:00:00Z') })),
  ]

  assert.deepEqual(
    buildTrending(catalog, events, 30, now)?.courses.map(course => [course.name, course.delta]),
    [['Alfa', 10], ['Gama', 5], ['Beta', 0]],
  )
})

test('conta só os dias que os eventos cobrem de fato, até o limite da janela', () => {
  const catalog = [course(1, 'Medicina', 'Universidade Federal de Minas Gerais', 'MG')]
  const now = new Date('2026-12-15T08:07:00Z')
  const at = (student: number, createdAt: string) => (
    { event: 'result_view', session_id: `aluno-${student}`, course_code: 10, created_at: createdAt }
  )
  // Os eventos começaram em 06/12: a janela de 30 dias cobre só do dia 6 ao dia 15.
  const young = Array.from({ length: 30 }, (_, student) => at(student, '2026-12-10T12:00:00Z'))
  young.push(at(30, '2026-12-06T00:47:10Z'))
  const trending = buildTrending(catalog, young, 30, now)
  assert.equal(trending?.days, 10)
  assert.equal(trending?.since, '2026-12-06T00:47:10.000Z')

  // Com mais de 30 dias de dados, fica no limite da janela.
  const old = Array.from({ length: 30 }, (_, student) => at(student, '2026-11-15T09:00:00Z'))
  assert.equal(buildTrending(catalog, old, 30, now)?.days, 30)

  // Tudo nas últimas horas conta como um dia.
  const today = Array.from({ length: 30 }, (_, student) => at(student, '2026-12-15T07:00:00Z'))
  assert.equal(buildTrending(catalog, today, 30, now)?.days, 1)
})

test('conta cursos, instituições e estados só das ofertas da edição atual', () => {
  const catalog = [
    course(1, 'Medicina', 'Universidade Federal de Minas Gerais', 'MG'),
    course(2, 'Medicina', 'Universidade Federal do Rio de Janeiro', 'RJ'),
    course(3, 'Direito', 'Universidade Federal de Minas Gerais', 'MG'), // só em edições antigas
  ]
  const stats = buildDashboardStats(
    catalog,
    { edition: 2025, rows: [{ course_id: 1, applicants: 100, vacancies: 10 }] },
    { edition: 2025, rows: [] },
    null,
    new Date('2026-12-15T12:00:00Z'),
    [1, 2, 2, 99], // repetida e fora do catálogo não contam
  )
  assert.deepEqual(stats.totals, { edition: 2025, courses: 2, institutions: 2, states: 2, applications: 100 })
})
