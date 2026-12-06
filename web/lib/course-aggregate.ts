import type { FaqItem } from '@/lib/course-faq'
import { formatScore, institutionLabel, slugify } from '@/lib/course-seo'
import { MEDICINE_HUB_PATH } from '@/lib/medicine-seo'
import type { CourseSearchItem, CourseWeightVector } from '@/types/course'

export const TARGET_EDITION = 2027
export const MIN_OFFERS_PER_COURSE = 5
export const SCORE_THRESHOLDS = [600, 650, 700, 750, 800, 850] as const
export const WHERE_PASS_SCORES = [500, 550, 600, 650, 700, 750, 800] as const
export const WHERE_PASS_PATH = '/onde-passo-com-nota'
export const COURSE_AGGREGATE_PATH = '/nota-de-corte-curso'
export const WAITLIST_PATH = '/lista-de-espera-sisu'

const MEDICINE_SLUG = 'medicina'
const FAQ_THRESHOLD = 700
const MIN_VARIATION_OFFERS = 3

export interface AggregateOffer {
  course: CourseSearchItem
  /** Edition -> real ampla concorrência cut-off. */
  cutoffs: Record<number, number>
  /** Weights of the edition, else the newest edition before it. */
  weights: CourseWeightVector | null
}

export interface CourseGroup {
  slug: string
  name: string
  offers: AggregateOffer[]
}

const collator = new Intl.Collator('pt-BR')
const integer = new Intl.NumberFormat('pt-BR')

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? round2(sorted[mid]) : round2((sorted[mid - 1] + sorted[mid]) / 2)
}

export function countAtOrBelow(values: number[], score: number): number {
  return values.filter(value => value <= score).length
}

export function pickEdition(years: number[]): number | null {
  return years.length === 0 ? null : Math.max(...years)
}

export function courseSlugOf(name: string): string {
  return slugify(name)
}

export function courseAggregatePath(slug: string): string {
  return `${COURSE_AGGREGATE_PATH}/${slug}`
}

/** Medicina has its own hub; the aggregate route must not duplicate it. */
export function groupPath(group: CourseGroup): string {
  return group.slug === MEDICINE_SLUG ? MEDICINE_HUB_PATH : courseAggregatePath(group.slug)
}

export function groupOffersByCourse(
  courses: CourseSearchItem[],
  byCourseId: Map<number, number>,
  edition: number,
): CourseGroup[] {
  const bySlug = new Map<string, { offers: AggregateOffer[]; spellings: Map<string, number> }>()

  for (const course of courses) {
    const cutoff = byCourseId.get(course.id)
    if (cutoff === undefined) continue
    const slug = courseSlugOf(course.name)
    if (!slug) continue
    const entry = bySlug.get(slug) ?? { offers: [] as AggregateOffer[], spellings: new Map<string, number>() }
    entry.offers.push({ course, cutoffs: { [edition]: cutoff }, weights: null })
    entry.spellings.set(course.name, (entry.spellings.get(course.name) ?? 0) + 1)
    bySlug.set(slug, entry)
  }

  return Array.from(bySlug, ([slug, { offers, spellings }]) => {
    const [name] = Array.from(spellings).sort(([a, ca], [b, cb]) => cb - ca || collator.compare(a, b))[0]
    return { slug, name, offers }
  }).sort((a, b) => b.offers.length - a.offers.length || collator.compare(a.name, b.name))
}

export function eligibleGroups(groups: CourseGroup[]): CourseGroup[] {
  return groups.filter(group => group.offers.length >= MIN_OFFERS_PER_COURSE && group.slug !== MEDICINE_SLUG)
}

function compareOffers(left: AggregateOffer, right: AggregateOffer): number {
  return (
    collator.compare(institutionLabel(left.course.university) ?? '', institutionLabel(right.course.university) ?? '')
    || collator.compare(left.course.city ?? '', right.course.city ?? '')
    || left.course.code - right.course.code
  )
}

function cutoffOf(offer: AggregateOffer, edition: number): number {
  return offer.cutoffs[edition] ?? 0
}

/** Highest cut-off first; ties keep a stable alphabetical order. */
export function sortByCutoffDesc(offers: AggregateOffer[], edition: number): AggregateOffer[] {
  return [...offers].sort((a, b) => cutoffOf(b, edition) - cutoffOf(a, edition) || compareOffers(a, b))
}

export function summarizeGroup(group: CourseGroup, edition: number) {
  const sorted = sortByCutoffDesc(group.offers, edition)
  const lowestCutoff = cutoffOf(sorted[sorted.length - 1], edition)
  const lowest = sorted.filter(offer => cutoffOf(offer, edition) === lowestCutoff).sort(compareOffers)[0]
  return {
    offers: group.offers.length,
    institutions: new Set(group.offers.map(offer => offer.course.university?.trim()).filter(Boolean)).size,
    states: new Set(group.offers.map(offer => offer.course.state?.trim()).filter(Boolean)).size,
    highest: sorted[0],
    lowest,
    median: median(group.offers.map(offer => cutoffOf(offer, edition))) ?? 0,
  }
}

export function thresholdCounts(group: CourseGroup, edition: number, scores: readonly number[]) {
  const cutoffs = group.offers.map(offer => cutoffOf(offer, edition))
  return scores.map(score => ({ score, count: countAtOrBelow(cutoffs, score), total: cutoffs.length }))
}

export function medianByYear(group: CourseGroup): Array<{ year: number; median: number; offers: number }> {
  const byYear = new Map<number, number[]>()
  for (const offer of group.offers) {
    for (const [year, cutoff] of Object.entries(offer.cutoffs)) {
      const list = byYear.get(Number(year)) ?? []
      list.push(cutoff)
      byYear.set(Number(year), list)
    }
  }
  return Array.from(byYear, ([year, values]) => ({ year, median: median(values) ?? 0, offers: values.length }))
    .sort((a, b) => a.year - b.year)
}

export function variation(offer: AggregateOffer, edition: number): number | null {
  const current = offer.cutoffs[edition]
  const previous = offer.cutoffs[edition - 1]
  return current === undefined || previous === undefined ? null : round2(current - previous)
}

export function offersAtOrBelow(
  groups: CourseGroup[],
  edition: number,
  score: number,
  perCourse = 3,
  maxCourses = 80,
) {
  let totalOffers = 0
  let passingOffers = 0
  const passingGroups: Array<{ group: CourseGroup; passing: number; total: number; top: AggregateOffer[] }> = []

  for (const group of groups) {
    totalOffers += group.offers.length
    const passing = group.offers.filter(offer => cutoffOf(offer, edition) <= score)
    passingOffers += passing.length
    if (passing.length === 0) continue
    passingGroups.push({
      group,
      passing: passing.length,
      total: group.offers.length,
      top: sortByCutoffDesc(passing, edition).slice(0, perCourse),
    })
  }

  passingGroups.sort((a, b) => b.passing - a.passing || collator.compare(a.group.name, b.group.name))
  return {
    totalOffers,
    passingOffers,
    passingCourses: passingGroups.length,
    courses: passingGroups.slice(0, maxCourses),
  }
}

export function pointsFromSlug(value: string): number | null {
  if (!/^\d{3}$/.test(value)) return null
  const points = Number(value)
  return (WHERE_PASS_SCORES as readonly number[]).includes(points) ? points : null
}

export function offerPlaceOf(course: CourseSearchItem): string {
  return [course.city, course.state].filter(Boolean).join('/')
}

export function formatCount(n: number, singular: string, plural: string): string {
  return `${integer.format(n)} ${n === 1 ? singular : plural}`
}

export function formatVariation(value: number): string {
  const text = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(value))
  return value > 0 ? `+${text}` : value < 0 ? `-${text}` : text
}

export function formatWeights(weights: CourseWeightVector | null): string {
  if (!weights) return 'Sem dado'
  const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
  const part = (label: string, value: number | null) => `${label} ${value === null ? 'Sem dado' : fmt.format(value)}`
  return [
    part('Red', weights.peso_red),
    part('Ling', weights.peso_ling),
    part('Mat', weights.peso_mat),
    part('CH', weights.peso_ch),
    part('CN', weights.peso_cn),
  ].join(' · ')
}

export function courseAggregateHeading(name: string, edition: number): string {
  return edition < TARGET_EDITION
    ? `Nota de corte de ${name} no SISU ${TARGET_EDITION} (referência SISU ${edition})`
    : `Nota de corte de ${name} no SISU ${edition}`
}

export function courseAggregateTitle(name: string, edition: number): string {
  return `Nota de corte de ${name} no SISU ${Math.max(edition, TARGET_EDITION)}: todas as ofertas e medianas`
}

export function courseAggregateDescription(group: CourseGroup, edition: number): string {
  const summary = summarizeGroup(group, edition)
  return `${integer.format(summary.offers)} ofertas de ${group.name} em ${integer.format(summary.institutions)} instituições: maior, mediana e menor nota de corte da ampla concorrência no SISU ${edition}, com pesos e simulador.`
}

function offerWhere(offer: AggregateOffer): string {
  const place = offerPlaceOf(offer.course)
  return [institutionLabel(offer.course.university) ?? 'instituição não informada', place].filter(Boolean).join(', ')
}

export function courseAggregateAnswer(group: CourseGroup, edition: number): string {
  const s = summarizeGroup(group, edition)
  const n = formatCount(s.offers, 'oferta', 'ofertas')
  const i = formatCount(s.institutions, 'instituição', 'instituições')
  const e = formatCount(s.states, 'estado', 'estados')
  return `No SISU ${edition}, ${group.name} teve ${n} com nota de corte na ampla concorrência, em ${i} de ${e}. A maior nota de corte foi ${formatScore(cutoffOf(s.highest, edition))} (${offerWhere(s.highest)}), a mediana foi ${formatScore(s.median)} e a menor foi ${formatScore(cutoffOf(s.lowest, edition))} (${offerWhere(s.lowest)}).`
}

export function courseAggregateFaq(group: CourseGroup, edition: number): FaqItem[] {
  const s = summarizeGroup(group, edition)
  const name = group.name
  const k = countAtOrBelow(group.offers.map(offer => cutoffOf(offer, edition)), FAQ_THRESHOLD)
  const faq: FaqItem[] = [
    { question: `Qual a nota de corte de ${name} no SISU ${edition}?`, answer: courseAggregateAnswer(group, edition) },
    {
      question: `Qual a maior nota de corte de ${name}?`,
      answer: `No SISU ${edition}, a maior nota de corte de ${name} na ampla concorrência foi ${formatScore(cutoffOf(s.highest, edition))}, em ${offerWhere(s.highest)}.`,
    },
    {
      question: `Qual a menor nota de corte de ${name}?`,
      answer: `No SISU ${edition}, a menor nota de corte de ${name} na ampla concorrência foi ${formatScore(cutoffOf(s.lowest, edition))}, em ${offerWhere(s.lowest)}.`,
    },
    {
      question: `Com ${FAQ_THRESHOLD} pontos eu passo em ${name}?`,
      answer: `Com média ponderada de ${FAQ_THRESHOLD}, a nota de corte do SISU ${edition} estaria ao seu alcance em ${integer.format(k)} das ${integer.format(s.offers)} ofertas de ${name}. A média ponderada muda em cada oferta, porque cada instituição define pesos diferentes, então simule com as suas notas.`,
    },
  ]

  const changes = group.offers.map(offer => variation(offer, edition)).filter((value): value is number => value !== null)
  if (changes.length >= MIN_VARIATION_OFFERS) {
    const up = changes.filter(value => value > 0).length
    const down = changes.filter(value => value < 0).length
    faq.push({
      question: `A nota de corte de ${name} subiu ou caiu?`,
      answer: `Das ${integer.format(changes.length)} ofertas de ${name} com nota de corte nas edições ${edition - 1} e ${edition}, ${integer.format(up)} subiram, ${integer.format(down)} caíram e ${integer.format(changes.length - up - down)} ficaram iguais.`,
    })
  }

  faq.push({
    question: `Como simular minha nota para ${name}?`,
    answer: `Digite suas notas de Linguagens, Ciências Humanas, Ciências da Natureza, Matemática e Redação no simulador XTRI SISU e escolha a oferta de ${name}. O simulador calcula sua nota ponderada com os pesos da instituição e compara com a nota de corte da modalidade escolhida.`,
  })
  return faq
}

export function whereToPassAnswer(score: number, edition: number, passingOffers: number, totalOffers: number, passingCourses: number): string {
  return `Com média ponderada de ${score}, a nota de corte da ampla concorrência no SISU ${edition} estaria ao seu alcance em ${integer.format(passingOffers)} de ${integer.format(totalOffers)} ofertas, em ${integer.format(passingCourses)} cursos.`
}

export function whereToPassFaq(
  score: number,
  edition: number,
  passingOffers: number,
  totalOffers: number,
  passingCourses: number,
): FaqItem[] {
  return [
    {
      question: `Onde passo com ${score} pontos no ENEM?`,
      answer: whereToPassAnswer(score, edition, passingOffers, totalOffers, passingCourses),
    },
    {
      question: `${score} pontos é suficiente para passar no SISU?`,
      answer: `Depende do curso, da instituição e dos pesos de cada oferta. No SISU ${edition}, a nota de corte da ampla concorrência foi igual ou menor que ${score} em ${integer.format(passingOffers)} de ${integer.format(totalOffers)} ofertas. Simule com as suas notas para ver a sua média ponderada em cada oferta.`,
    },
    {
      question: 'A média ponderada é igual à média do ENEM?',
      answer: 'Não. A média do ENEM é a média simples das cinco provas. A média ponderada usa os pesos definidos por cada curso, então muda de oferta para oferta.',
    },
  ]
}

export const WAITLIST_TITLE = 'Lista de espera do SISU: como funciona e como escolher suas duas opções'
export const WAITLIST_FAQ: FaqItem[] = [
  {
    question: 'Quando sai a lista de espera do SISU?',
    answer: 'As datas são definidas no edital do MEC. Consulte o calendário oficial em sisu.mec.gov.br.',
  },
  {
    question: 'Preciso fazer algo para entrar na lista de espera?',
    answer: 'Os procedimentos e os prazos para participar da lista de espera estão no edital do MEC. Consulte o edital em sisu.mec.gov.br.',
  },
  {
    question: 'Como saber minhas chances antes de escolher as opções?',
    answer: 'Use o simulador para comparar a sua média ponderada com a nota de corte de cada oferta.',
  },
]
