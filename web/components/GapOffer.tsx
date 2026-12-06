'use client'

import { ArrowRight } from 'lucide-react'
import { gapAdvice, gapHeadline, computeGapPlan, MISSING_EPSILON } from '@/lib/gap'
import { OFFER_PRICE, OFFER_TITLE, offerUrl, trackOfferClick } from '@/lib/offer'
import type { CourseWeights, Scores } from '@/lib/score-core'
import LeadCapture from './LeadCapture'
import styles from './GapOffer.module.css'

interface GapOfferProps {
  courseCode: number
  courseName: string
  institution: string
  margin: number | null
  scores: Scores
  weights: CourseWeights | null
  hasScores: boolean
}

export default function GapOffer({
  courseCode,
  courseName,
  institution,
  margin,
  scores,
  weights,
  hasScores,
}: GapOfferProps) {
  if (!hasScores || margin === null) return null

  const courseLabel = institution ? `${courseName} - ${institution}` : courseName
  const plan = computeGapPlan({ margin, scores, weights })

  if (plan) {
    return (
      <section className={styles.gap} aria-labelledby="gap-title">
        <h3 id="gap-title" className={styles.title}>{gapHeadline(plan, courseName, institution)}</h3>
        <p className={styles.advice}>{gapAdvice(plan)}</p>
        <a
          className={styles.cta}
          href={offerUrl('resultado_falta', courseCode)}
          target="_blank"
          rel="noopener"
          onClick={() => trackOfferClick('resultado_falta', courseCode)}
        >
          Montar meu plano para o ENEM 2027 <ArrowRight size={18} aria-hidden="true" />
          <span className={styles.srOnly}> (abre em nova aba)</span>
        </a>
        <p className={styles.sub}>{OFFER_TITLE} · {OFFER_PRICE}</p>
        <LeadCapture courseCode={courseCode} courseLabel={courseLabel} gap={margin} />
      </section>
    )
  }

  if (margin > -MISSING_EPSILON) {
    return (
      <section className={styles.gap} aria-label="Avisos e plataforma XTRI">
        <p role="status" className={styles.advice}>
          Sua média passa a nota de corte de referência desta oferta.
        </p>
        <a
          className={styles.quiet}
          href={offerUrl('resultado_passa', courseCode)}
          target="_blank"
          rel="noopener"
          onClick={() => trackOfferClick('resultado_passa', courseCode)}
        >
          Quer folga para o ENEM 2027? Conheça a plataforma
          <span className={styles.srOnly}> (abre em nova aba)</span>
        </a>
        <LeadCapture courseCode={courseCode} courseLabel={courseLabel} gap={margin} />
      </section>
    )
  }

  return null
}
