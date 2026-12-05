import assert from 'node:assert/strict'
import test from 'node:test'

import { AREA_ORDER, computeGapPlan, gapAdvice, gapHeadline } from '../lib/gap'
import { calculateWeightedScore, type CourseWeights, type Scores } from '../lib/score-core'

const FIXTURE_WEIGHTS: CourseWeights = {
  peso_red: 1, peso_ling: 1.5, peso_ch: 1.5, peso_cn: 3, peso_mat: 1,
}

const all = (value: number): Scores => ({
  redacao: value, linguagens: value, humanas: value, natureza: value, matematica: value,
})

test('fixture 1/1,5/1,5/3/1 com 700 em tudo: natureza rende 3,75 e faltam 69,86', () => {
  const plan = computeGapPlan({ margin: -69.86, scores: all(700), weights: FIXTURE_WEIGHTS })
  assert.ok(plan)
  assert.equal(plan.bestArea, 'natureza')
  assert.equal(plan.deltaPer10, 3.75)
  assert.equal(plan.missing, 69.86)
  assert.equal(plan.allEqual, false)
  assert.equal(gapHeadline(plan, 'Medicina', 'UFGD'), 'Faltam 69,86 pontos para Medicina na UFGD.')
  assert.equal(
    gapAdvice(plan),
    'Com os pesos desta oferta, Ciências da Natureza é a que mais rende: cada 10 pontos nela sobem sua média ponderada em 3,75.',
  )
})

test('instituição vazia gera o headline sem "na"', () => {
  const plan = computeGapPlan({ margin: -1, scores: all(700), weights: FIXTURE_WEIGHTS })!
  assert.equal(gapHeadline(plan, 'Medicina', ''), 'Faltam 1,00 pontos para Medicina.')
})

test('empate de pesos escolhe a menor nota e depois a ordem fixa', () => {
  const weights = { ...FIXTURE_WEIGHTS, peso_ch: 3, peso_cn: 3 }
  const lowNatureza = computeGapPlan({
    margin: -10, weights, scores: { ...all(700), humanas: 600, natureza: 500 },
  })
  assert.equal(lowNatureza?.bestArea, 'natureza')
  const tied = computeGapPlan({
    margin: -10, weights, scores: { ...all(700), humanas: 600, natureza: 600 },
  })
  assert.equal(tied?.bestArea, 'humanas')
})

test('todos os pesos iguais: texto próprio e cita a menor nota', () => {
  const weights: CourseWeights = { peso_red: 2, peso_ling: 2, peso_ch: 2, peso_cn: 2, peso_mat: 2 }
  const plan = computeGapPlan({
    margin: -10, weights, scores: { ...all(700), matematica: 500 },
  })!
  assert.equal(plan.allEqual, true)
  assert.equal(plan.lowestScoreArea, 'matematica')
  assert.equal(plan.deltaPer10, 2)
  const advice = gapAdvice(plan)
  assert.match(advice, /todas as áreas valem igual/)
  assert.match(advice, /Matemática\.$/)
})

test('área no teto é descartada se outra tiver espaço', () => {
  const plan = computeGapPlan({
    margin: -10, weights: FIXTURE_WEIGHTS, scores: { ...all(700), natureza: 1000 },
  })
  assert.equal(plan?.bestArea, 'linguagens')

  const allCapped = computeGapPlan({ margin: -10, weights: FIXTURE_WEIGHTS, scores: all(1000) })
  assert.equal(allCapped?.bestArea, 'natureza')
})

test('peso zero nunca é escolhido', () => {
  const weights = { ...FIXTURE_WEIGHTS, peso_cn: 0 }
  const plan = computeGapPlan({ margin: -10, weights, scores: all(700) })
  assert.notEqual(plan?.bestArea, 'natureza')
  assert.equal(plan?.bestArea, 'linguagens')
})

test('devolve null quando passa, não há margem ou os pesos são inutilizáveis', () => {
  const scores = all(700)
  assert.equal(computeGapPlan({ margin: 0, scores, weights: FIXTURE_WEIGHTS }), null)
  assert.equal(computeGapPlan({ margin: 5, scores, weights: FIXTURE_WEIGHTS }), null)
  assert.equal(computeGapPlan({ margin: null, scores, weights: FIXTURE_WEIGHTS }), null)
  assert.equal(computeGapPlan({ margin: -0.004, scores, weights: FIXTURE_WEIGHTS }), null)
  assert.equal(computeGapPlan({ margin: -10, scores, weights: null }), null)
  assert.equal(computeGapPlan({ margin: -10, scores, weights: { ...FIXTURE_WEIGHTS, peso_cn: null } }), null)
  const zero = { peso_red: 0, peso_ling: 0, peso_ch: 0, peso_cn: 0, peso_mat: 0 }
  assert.equal(computeGapPlan({ margin: -10, scores, weights: zero }), null)
})

test('deltaPer10 coincide com o ganho real da média ponderada', () => {
  const scores: Scores = { redacao: 640, linguagens: 710, humanas: 690, natureza: 600, matematica: 720 }
  const plan = computeGapPlan({ margin: -20, scores, weights: FIXTURE_WEIGHTS })!
  const before = calculateWeightedScore(scores, FIXTURE_WEIGHTS).average!
  const raised = { ...scores, [plan.bestArea]: scores[plan.bestArea] + 10 }
  const after = calculateWeightedScore(raised, FIXTURE_WEIGHTS).average!
  assert.ok(Math.abs(plan.deltaPer10 - (after - before)) < 1e-9)
  assert.equal(AREA_ORDER.length, 5)
})
