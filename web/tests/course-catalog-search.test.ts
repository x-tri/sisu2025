import assert from 'node:assert/strict'
import test from 'node:test'

import { searchCourseCatalog } from '../lib/course-catalog-search'
import type { CourseSearchItem } from '../types/course'

function makeCourse(
  id: number,
  name: string,
  university: string,
  city: string,
  state: string
): CourseSearchItem {
  return {
    id,
    code: 10_000 + id,
    name,
    university,
    campus: 'Campus',
    city,
    state,
    degree: 'Bacharelado',
    schedule: 'Integral',
  }
}

const CATALOG = [
  makeCourse(1, 'Medicina', 'Universidade Federal do Maranhão', 'São Luís', 'MA'),
  makeCourse(2, 'Administração', 'Universidade Federal do Maranhão', 'Imperatriz', 'MA'),
  makeCourse(3, 'Medicina', 'Universidade Federal do Rio Grande do Norte', 'Natal', 'RN'),
  makeCourse(4, 'Biomedicina', 'Universidade Federal de Pernambuco', 'Recife', 'PE'),
  makeCourse(5, 'Ciência da Computação', 'Universidade Federal de Minas Gerais', 'Belo Horizonte', 'MG'),
  makeCourse(6, 'Matemática', 'Universidade Federal do Rio Grande do Norte', 'Natal', 'RN'),
]

test('busca todas as ofertas de uma instituição por sigla', () => {
  for (const query of ['UFMA', 'ufma', ' UFMA ']) {
    const result = searchCourseCatalog(CATALOG, query, 30, 0)
    assert.equal(result.total, 2)
    assert.ok(result.courses.every(course => course.university === 'Universidade Federal do Maranhão'))
  }
})

test('busca estado por código ou nome sem confundir MA com Matemática', () => {
  for (const query of ['MA', 'Maranhão', 'maranhao']) {
    const result = searchCourseCatalog(CATALOG, query, 30, 0)
    assert.equal(result.total, 2)
    assert.ok(result.courses.every(course => course.state === 'MA'))
    assert.ok(result.courses.every(course => course.name !== 'Matemática'))
  }
})

test('busca cursos e cidades sem exigir acentos', () => {
  assert.deepEqual(
    searchCourseCatalog(CATALOG, 'sao luis', 30, 0).courses.map(course => course.id),
    [1]
  )
  assert.deepEqual(
    searchCourseCatalog(CATALOG, 'administracao', 30, 0).courses.map(course => course.id),
    [2]
  )
  assert.deepEqual(
    searchCourseCatalog(CATALOG, 'ciencia da computacao', 30, 0).courses.map(course => course.id),
    [5]
  )
})

test('aceita intenção combinada de curso e instituição', () => {
  const result = searchCourseCatalog(CATALOG, 'medicina UFMA', 30, 0)
  assert.equal(result.total, 1)
  assert.equal(result.courses[0]?.id, 1)
})

test('prioriza Medicina antes de Biomedicina', () => {
  const names = searchCourseCatalog(CATALOG, 'medicina', 30, 0).courses.map(course => course.name)
  assert.deepEqual(names, ['Medicina', 'Medicina', 'Biomedicina'])
})

test('pagina o catálogo completo sem lacunas ou duplicatas', () => {
  const catalog = Array.from({ length: 65 }, (_, index) => (
    makeCourse(index + 100, 'Medicina', 'Universidade Federal do Maranhão', 'São Luís', 'MA')
  ))
  const first = searchCourseCatalog(catalog, 'medicina', 30, 0)
  const second = searchCourseCatalog(catalog, 'medicina', 30, 30)
  const third = searchCourseCatalog(catalog, 'medicina', 30, 60)
  const ids = [...first.courses, ...second.courses, ...third.courses].map(course => course.id)

  assert.equal(first.total, 65)
  assert.equal(second.total, 65)
  assert.equal(third.total, 65)
  assert.equal(first.courses.length, 30)
  assert.equal(second.courses.length, 30)
  assert.equal(third.courses.length, 5)
  assert.equal(new Set(ids).size, 65)
})

const UFJF = 'Universidade Federal de Juiz de Fora'

function available(
  id: number,
  name: string,
  oferta_ultima_edicao: boolean | null | undefined,
  overrides: Partial<CourseSearchItem> = {},
): CourseSearchItem {
  return {
    ...makeCourse(id, name, UFJF, 'Juiz de Fora', 'MG'),
    oferta_ultima_edicao,
    ...overrides,
  }
}

test('enfermagem UFJF coloca a oferta ativa antes da descontinuada', () => {
  const catalog = [
    available(1, 'ABI - Enfermagem', false, { code: 8105 }),
    available(2, 'Enfermagem', true, { code: 2126 }),
  ]

  const result = searchCourseCatalog(catalog, 'enfermagem ufjf', 30, 0)

  assert.deepEqual(result.courses.map(course => course.code), [2126, 8105])
  assert.equal(result.total, 2)
})

test('status nulo pertence ao grupo ativo junto com true', () => {
  const catalog = [
    available(1, 'Zootecnia', null),
    available(2, 'Agronomia', true),
    available(3, 'Medicina Veterinária', false),
  ]
  const result = searchCourseCatalog(catalog, 'juiz de fora', 30, 0)

  assert.deepEqual(
    result.courses.map(course => course.id),
    [2, 1, 3],
  )

  const reversed = searchCourseCatalog([
    available(1, 'Agronomia', null),
    available(2, 'Zootecnia', true),
  ], 'juiz de fora', 30, 0)
  assert.deepEqual(reversed.courses.map(course => course.id), [1, 2])
})

test('correspondência exata descontinuada fica abaixo de correspondência parcial ativa', () => {
  const catalog = [
    available(1, 'Enfermagem', false),
    available(2, 'Técnico em Enfermagem', true),
  ]
  const result = searchCourseCatalog(catalog, 'enfermagem', 30, 0)

  assert.deepEqual(result.courses.map(course => course.id), [2, 1])
})

test('filtro de estado é respeitado na priorização de disponibilidade', () => {
  const catalog = [
    available(1, 'Enfermagem', false),
    available(2, 'Enfermagem', null, { state: 'SP', city: 'São Paulo' }),
  ]
  const result = searchCourseCatalog(catalog, 'enfermagem', 30, 0, 'MG')

  assert.equal(result.total, 1)
  assert.equal(result.courses[0]?.id, 1)
})

test('paginação atravessa a fronteira ativo e descontinuado sem lacunas', () => {
  const catalog = [
    available(1, 'Enfermagem A', false),
    available(2, 'Enfermagem B', null),
    available(3, 'Enfermagem C', true),
    available(4, 'Enfermagem D', false),
  ]
  const first = searchCourseCatalog(catalog, 'enfermagem', 2, 0)
  const second = searchCourseCatalog(catalog, 'enfermagem', 2, 2)
  const ids = [...first.courses, ...second.courses].map(course => course.id)

  assert.deepEqual(first.courses.map(course => course.id), [2, 3])
  assert.deepEqual(second.courses.map(course => course.id), [1, 4])
  assert.equal(new Set(ids).size, 4)
  assert.equal(first.total, 4)
  assert.equal(second.total, 4)
})

test('ABI Educação Física permanece ativo quando o catálogo não o descontinua', () => {
  const catalog = [
    available(1, 'ABI - Educação Física', true, { code: 8103 }),
    available(2, 'Educação Física', true, { code: 6477 }),
  ]
  const result = searchCourseCatalog(catalog, 'educacao fisica ufjf', 30, 0)

  assert.deepEqual(
    result.courses.map(course => course.code).sort((a, b) => a - b),
    [6477, 8103],
  )
})
