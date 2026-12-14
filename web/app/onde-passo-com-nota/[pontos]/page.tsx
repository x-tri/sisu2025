import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import PageViewTracker from '@/components/PageViewTracker'
import PlatformOffer from '@/components/PlatformOffer'
import SeoShell, { type Crumb } from '@/components/seo/SeoShell'
import styles from '@/components/seo/SeoShell.module.css'
import {
  MIN_OFFERS_PER_COURSE,
  WHERE_PASS_PATH,
  WHERE_PASS_SCORES,
  groupPath,
  offerPlaceOf,
  offersAtOrBelow,
  pointsFromSlug,
  whereToPassAnswer,
  whereToPassFaq,
} from '@/lib/course-aggregate'
import { faqJsonLd } from '@/lib/course-faq'
import { loadCourseGroups } from '@/lib/course-page-data'
import { formatScore, institutionLabel, serializeJsonLd } from '@/lib/course-seo'

export const revalidate = 3600

export async function generateStaticParams(): Promise<Array<{ pontos: string }>> {
  return []
}

interface PageProps {
  params: { pontos: string }
}

const MAX_COURSES = 80
const integer = new Intl.NumberFormat('pt-BR')

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const points = pointsFromSlug(params.pontos)
  const loaded = points === null ? null : await loadCourseGroups()
  if (points === null || !loaded) return { title: 'Página não encontrada', robots: { index: false, follow: true } }

  const title = `Onde passo com ${points} pontos no ENEM: cursos e notas de corte do SISU`
  const description = `Veja em quais cursos e ofertas a nota de corte da ampla concorrência do SISU ${loaded.edition} foi igual ou menor que ${points} pontos de média ponderada.`
  const canonical = `${WHERE_PASS_PATH}/${points}`

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: 'website', locale: 'pt_BR' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function WherePassPage({ params }: PageProps): Promise<JSX.Element> {
  const points = pointsFromSlug(params.pontos)
  if (points === null) notFound()

  const loaded = await loadCourseGroups()
  if (!loaded) notFound()

  const { edition, groups } = loaded
  const result = offersAtOrBelow(groups, edition, points, 3, MAX_COURSES)
  const path = `${WHERE_PASS_PATH}/${points}`
  const faq = whereToPassFaq(points, edition, result.passingOffers, result.totalOffers, result.passingCourses)
  const index = WHERE_PASS_SCORES.indexOf(points as (typeof WHERE_PASS_SCORES)[number])
  const neighbours = [WHERE_PASS_SCORES[index - 1], WHERE_PASS_SCORES[index + 1]].filter(
    (score): score is (typeof WHERE_PASS_SCORES)[number] => score !== undefined,
  )
  const crumbs: Crumb[] = [
    { name: 'Simulador SISU', href: '/' },
    { name: 'Onde passo com sua nota', href: WHERE_PASS_PATH },
    { name: `${points} pontos` },
  ]

  return (
    <SeoShell crumbs={crumbs} currentPath={path}>
      <PageViewTracker />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd(faq)) }} />

      <section className={styles.hero} aria-labelledby="resumo">
        <h1 id="resumo">Onde passo com {points} pontos no ENEM</h1>
        <p className={styles.heroLead}>
          {whereToPassAnswer(points, edition, result.passingOffers, result.totalOffers, result.passingCourses)}
        </p>
      </section>

      <section className={styles.card} aria-labelledby="aviso">
        <h2 id="aviso" className={styles.srOnly}>Aviso sobre a média ponderada</h2>
        <p>
          Atenção: a média ponderada muda em cada oferta, porque cada curso e instituição define pesos diferentes para as
          provas. Os cortes abaixo são de uma edição anterior e não garantem o resultado da próxima. Informe suas notas no
          simulador para ver a sua média em cada oferta.
        </p>
        <div className={styles.heroActions}>
          <Link className={styles.cta} href="/">Simular com as minhas notas</Link>
        </div>
      </section>

      <PlatformOffer position="curso" showPrice={false} />

      <section className={styles.card} aria-labelledby="cursos">
        <h2 id="cursos">Cursos com nota de corte ao seu alcance no SISU {edition}</h2>
        {result.passingCourses > MAX_COURSES ? (
          <p className={styles.muted}>Mostrando os {MAX_COURSES} cursos com mais ofertas ao seu alcance.</p>
        ) : null}
        {result.courses.map(({ group, passing, total, top }) => (
          <div key={group.slug}>
            <h3>
              {group.slug === 'medicina' || group.offers.length >= MIN_OFFERS_PER_COURSE ? (
                <Link className={styles.link} href={groupPath(group)}>{group.name}</Link>
              ) : group.name}
              <span className={styles.muted}> · {integer.format(passing)} de {integer.format(total)} ofertas</span>
            </h3>
            <ul className={styles.linkList}>
              {top.map(offer => (
                <li key={offer.course.code}>
                  {[institutionLabel(offer.course.university) ?? 'Instituição', offerPlaceOf(offer.course)].filter(Boolean).join(', ')}
                  : {formatScore(offer.cutoffs[edition])}{' '}
                  <Link className={styles.link} href={`/?courseCode=${offer.course.code}`}>Simular</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className={styles.card} aria-labelledby="perguntas">
        <h2 id="perguntas">Perguntas frequentes sobre {points} pontos no SISU</h2>
        <dl className={styles.faq}>
          {faq.map(item => (
            <div key={item.question}>
              <dt>{item.question}</dt>
              <dd>{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.card} aria-labelledby="outras">
        <h2 id="outras">Outras notas</h2>
        <ul className={styles.linkList}>
          {neighbours.map(score => (
            <li key={score}>
              <Link className={styles.link} href={`${WHERE_PASS_PATH}/${score}`}>Onde passo com {score} pontos no ENEM</Link>
            </li>
          ))}
          <li><Link className={styles.link} href={WHERE_PASS_PATH}>Todas as notas</Link></li>
        </ul>
      </section>
    </SeoShell>
  )
}
