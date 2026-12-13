import assert from 'node:assert/strict'
import test from 'node:test'

import { buildDashboardStats } from '../lib/dashboard-stats'
import type { CourseSearchItem } from '../types/course'

const course = (id: number, name: string, university: string, state: string): CourseSearchItem => ({
  id, code: id * 10, name, university, campus: null, city: null, state, degree: null, schedule: null,
})

test('monta os rankings do dashboard a partir das linhas de ampla concorrência', () => {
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
      edition: 2026,
      rows: [
        { course_id: 2, cut_score: 833.86, vacancies: 96 },
        { course_id: 3, cut_score: 0, vacancies: 40 },    // zero é "sem dado"
        { course_id: 1, cut_score: 812.48, vacancies: 160 },
      ],
    },
    new Date('2026-12-13T12:00:00Z'),
  )

  assert.deepEqual(stats.totals, { courses: 4, institutions: 2, states: 2, applications: 270 })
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
  assert.deepEqual(stats.highestCutoffs.edition, 2026)
  assert.deepEqual(stats.highestCutoffs.offers.map(offer => [offer.code, offer.cutoff]), [[20, 833.86], [10, 812.48]])
})
