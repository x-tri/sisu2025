import { formatScore, type CourseWeights, type Scores } from './score-core'

export type AreaKey = 'redacao' | 'linguagens' | 'matematica' | 'humanas' | 'natureza'

export const AREA_ORDER: AreaKey[] = ['redacao', 'linguagens', 'matematica', 'humanas', 'natureza']

export const AREA_LABELS: Record<AreaKey, string> = {
  redacao: 'Redação',
  linguagens: 'Linguagens',
  matematica: 'Matemática',
  humanas: 'Ciências Humanas',
  natureza: 'Ciências da Natureza',
}

export interface GapPlan {
  missing: number
  deltaPer10: number
  bestArea: AreaKey
  allEqual: boolean
  lowestScoreArea: AreaKey
}

export const MISSING_EPSILON = 0.005

const SCORE_CEILING = 990

const W: Record<AreaKey, keyof CourseWeights> = {
  redacao: 'peso_red',
  linguagens: 'peso_ling',
  matematica: 'peso_mat',
  humanas: 'peso_ch',
  natureza: 'peso_cn',
}

export function computeGapPlan(input: {
  margin: number | null
  scores: Scores
  weights: CourseWeights | null
}): GapPlan | null {
  const { margin, scores, weights } = input
  if (margin === null || !Number.isFinite(margin) || margin > -MISSING_EPSILON) return null
  if (!weights) return null

  const w = {} as Record<AreaKey, number>
  for (const area of AREA_ORDER) {
    const value = weights[W[area]]
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
    w[area] = value
  }
  const total = AREA_ORDER.reduce((sum, area) => sum + w[area], 0)
  if (total <= 0) return null

  const weighted = AREA_ORDER.filter(area => w[area] > 0)
  const withRoom = weighted.filter(area => scores[area] <= SCORE_CEILING)
  const candidates = withRoom.length > 0 ? withRoom : weighted

  const bestArea = candidates.reduce((best, area) => {
    if (w[area] !== w[best]) return w[area] > w[best] ? area : best
    return scores[area] < scores[best] ? area : best
  })
  const lowestScoreArea = AREA_ORDER.reduce((low, area) => (scores[area] < scores[low] ? area : low))

  return {
    missing: Math.round(Math.abs(margin) * 100) / 100,
    deltaPer10: (10 * w[bestArea]) / total,
    bestArea,
    allEqual: new Set(AREA_ORDER.map(area => w[area])).size === 1,
    lowestScoreArea,
  }
}

export function gapHeadline(plan: GapPlan, course: string, institution: string): string {
  const target = institution ? `${course} na ${institution}` : course
  return `Faltam ${formatScore(plan.missing)} pontos para ${target}.`
}

export function gapAdvice(plan: GapPlan): string {
  const delta = formatScore(plan.deltaPer10)
  if (plan.allEqual) {
    return `Com os pesos desta oferta, todas as áreas valem igual: cada 10 pontos em qualquer uma sobem sua média ponderada em ${delta}. Onde você tem mais espaço para subir: ${AREA_LABELS[plan.lowestScoreArea]}.`
  }
  return `Com os pesos desta oferta, ${AREA_LABELS[plan.bestArea]} é a que mais rende: cada 10 pontos nela sobem sua média ponderada em ${delta}.`
}
