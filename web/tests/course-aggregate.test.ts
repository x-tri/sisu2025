import assert from 'node:assert/strict'
import test from 'node:test'

import {
  WAITLIST_FAQ,
  WAITLIST_TITLE,
  WHERE_PASS_SCORES,
  SCORE_THRESHOLDS,
  countAtOrBelow,
  courseAggregateAnswer,
  courseAggregateDescription,
  courseAggregateFaq,
  courseAggregateHeading,
  courseAggregateTitle,
  eligibleGroups,
  groupOffersByCourse,
  median,
  medianByYear,
  offersAtOrBelow,
  pointsFromSlug,
  summarizeGroup,
  thresholdCounts,
  variation,
  whereToPassFaq,
  type CourseGroup,
} from '../lib/course-aggregate'
import type { CourseSearchItem } from '../types/course'

let nextId = 1
function course(name: string, overrides: Partial<CourseSearchItem> = {}): CourseSearchItem {
  const id = nextId++
  return {
    id,
    code: 1000 + id,
    name,
    university: `Universidade ${id}`,
    campus: null,
    city: `Cidade ${id}`,
    state: 'MS',
    degree: 'Bacharelado',
    schedule: 'Integral',
    ...overrides,
  }
}

function previousCutoff(value: number | undefined): Record<number, number> {
  return value === undefined ? {} : { 2025: value }
}

function group(name: string, cutoffs: number[], previous: Array<number | undefined> = []): CourseGroup {
  return {
    slug: name.toLowerCase(),
    name,
    offers: cutoffs.map((cutoff, index) => ({
      course: course(name),
      cutoffs: { 2026: cutoff, ...previousCutoff(previous[index]) },
      weights: null,
    })),
  }
}

test('median', () => {
  assert.equal(median([]), null)
  assert.equal(median([5]), 5)
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([700.1, 700.2]), 700.15)
})

test('countAtOrBelow conta o valor igual e respeita os limites', () => {
  assert.equal(countAtOrBelow([600, 700, 800], 700), 2)
  assert.equal(countAtOrBelow([600, 700], 0), 0)
  assert.equal(countAtOrBelow([600, 700], 1000), 2)
})

test('groupOffersByCourse agrupa, ignora sem corte e usa a grafia mais frequente', () => {
  const courses = [
    course('Administração'),
    course('Administracao'),
    course('Administração'),
    course('Direito'),
    course('Sem corte'),
  ]
  const byCourseId = new Map(courses.slice(0, 4).map((item, index) => [item.id, 600 + index]))
  const groups = groupOffersByCourse(courses, byCourseId, 2026)

  assert.deepEqual(groups.map(item => [item.slug, item.name, item.offers.length]), [
    ['administracao', 'Administração', 3],
    ['direito', 'Direito', 1],
  ])
  assert.equal(groups[0].offers[0].cutoffs[2026], 600)
})

test('eligibleGroups exige 5 ofertas e exclui Medicina', () => {
  const groups = [group('Cinco', [1, 2, 3, 4, 5]), group('Quatro', [1, 2, 3, 4]), group('Medicina', [1, 2, 3, 4, 5, 6])]
  assert.deepEqual(eligibleGroups(groups).map(item => item.name), ['Cinco'])
})

test('summarizeGroup', () => {
  const g = group('Curso', [700, 800, 600])
  g.offers[2].course.university = g.offers[0].course.university
  const s = summarizeGroup(g, 2026)
  assert.equal(s.highest.cutoffs[2026], 800)
  assert.equal(s.lowest.cutoffs[2026], 600)
  assert.equal(s.median, 700)
  assert.equal(s.institutions, 2)
  assert.equal(s.states, 1)
})

test('thresholdCounts', () => {
  const rows = thresholdCounts(group('Curso', [600, 650, 900]), 2026, SCORE_THRESHOLDS)
  assert.equal(rows.length, 6)
  assert.deepEqual(rows.map(row => row.count), [1, 2, 2, 2, 2, 2])
  assert.ok(rows.every(row => row.total === 3))
})

test('medianByYear em ordem crescente', () => {
  const g = group('Curso', [700, 800], [600, undefined])
  assert.deepEqual(medianByYear(g), [
    { year: 2025, median: 600, offers: 1 },
    { year: 2026, median: 750, offers: 2 },
  ])
})

test('variation', () => {
  const [a, b] = group('Curso', [700.126, 700], [600.1, undefined]).offers
  assert.equal(variation(a, 2026), 100.03)
  assert.equal(variation(b, 2026), null)
  assert.equal(variation({ ...a, cutoffs: { 2026: 500, 2025: 600 } }, 2026), -100)
})

test('offersAtOrBelow não deixa o corte de cursos mudar os totais', () => {
  const groups = [
    group('A', [600, 610, 620, 630, 640]),
    group('B', [600]),
    group('C', [900]),
  ]
  const full = offersAtOrBelow(groups, 2026, 700, 3, 80)
  const cut = offersAtOrBelow(groups, 2026, 700, 3, 1)

  assert.equal(cut.courses.length, 1)
  assert.equal(cut.passingOffers, full.passingOffers)
  assert.equal(cut.passingCourses, full.passingCourses)
  assert.equal(full.passingOffers, 6)
  assert.equal(full.passingCourses, 2)
  assert.equal(full.totalOffers, 7)
  assert.deepEqual(full.courses[0].top.map(offer => offer.cutoffs[2026]), [640, 630, 620])
})

test('pointsFromSlug', () => {
  assert.equal(pointsFromSlug('500'), 500)
  assert.equal(pointsFromSlug('700'), 700)
  assert.equal(pointsFromSlug('800'), 800)
  for (const invalid of ['450', '900', '07', 'abc']) assert.equal(pointsFromSlug(invalid), null)
})

test('courseAggregateHeading', () => {
  assert.equal(courseAggregateHeading('Direito', 2026), 'Nota de corte de Direito no SISU 2027 (referência SISU 2026)')
  assert.equal(courseAggregateHeading('Direito', 2027), 'Nota de corte de Direito no SISU 2027')
})

test('courseAggregateFaq tem a pergunta de variação só com 3 ofertas nas duas edições', () => {
  const without = group('Curso', [700, 710, 720, 730, 740], [600, 600, undefined, undefined, undefined])
  const withVariation = group('Curso', [700, 710, 720, 730, 740], [600, 720, 720, undefined, undefined])
  assert.equal(courseAggregateFaq(without, 2026).length, 5)
  const faq = courseAggregateFaq(withVariation, 2026)
  assert.equal(faq.length, 6)
  assert.match(faq[4].answer, /1 subiram, 1 caíram e 1 ficaram iguais/)
})

test('textos gerados não têm travessão nem R$', () => {
  const g = group('Curso', [700, 710, 720, 730, 740], [600, 720, 720, undefined, undefined])
  const texts = [
    courseAggregateHeading(g.name, 2026),
    courseAggregateTitle(g.name, 2026),
    courseAggregateDescription(g, 2026),
    courseAggregateAnswer(g, 2026),
    ...courseAggregateFaq(g, 2026).flatMap(item => [item.question, item.answer]),
    ...whereToPassFaq(700, 2026, 3, 5, 2).flatMap(item => [item.question, item.answer]),
    WAITLIST_TITLE,
    ...WAITLIST_FAQ.flatMap(item => [item.question, item.answer]),
    ...WHERE_PASS_SCORES.map(String),
  ]
  for (const text of texts) {
    assert.ok(!/[—–]/.test(text), text)
    assert.ok(!/R\$/.test(text), text)
  }
})
