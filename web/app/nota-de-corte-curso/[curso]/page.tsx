import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'

import PageViewTracker from '@/components/PageViewTracker'
import PlatformOffer from '@/components/PlatformOffer'
import SeoShell, { type Crumb } from '@/components/seo/SeoShell'
import styles from '@/components/seo/SeoShell.module.css'
import {
  COURSE_AGGREGATE_PATH,
  MIN_OFFERS_PER_COURSE,
  SCORE_THRESHOLDS,
  WAITLIST_PATH,
  WHERE_PASS_PATH,
  courseAggregateAnswer,
  courseAggregateDescription,
  courseAggregateFaq,
  courseAggregateHeading,
  courseAggregatePath,
  courseAggregateTitle,
  formatVariation,
  formatWeights,
  medianByYear,
  offerPlaceOf,
  sortByCutoffDesc,
  summarizeGroup,
  thresholdCounts,
  variation,
} from '@/lib/course-aggregate'
import { faqJsonLd } from '@/lib/course-faq'
import { loadCourseGroupDetail, loadCourseGroups } from '@/lib/course-page-data'
import { coursePath, formatScore, institutionLabel, serializeJsonLd, slugify } from '@/lib/course-seo'
import { MEDICINE_HUB_PATH } from '@/lib/medicine-seo'

export const revalidate = 3600

export async function generateStaticParams(): Promise<Array<{ curso: string }>> {
  return []
}

interface PageProps {
  params: { curso: string }
}

const integer = new Intl.NumberFormat('pt-BR')
const NO_DATA = 'Sem dado'

async function findGroup(param: string) {
  const loaded = await loadCourseGroups()
  const group = loaded?.groups.find(item => item.slug === slugify(param))
  return loaded && group && group.offers.length >= MIN_OFFERS_PER_COURSE ? { edition: loaded.edition, group } : null
}

const NOT_FOUND_METADATA: Metadata = { title: 'Curso não encontrado', robots: { index: false, follow: true } }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  if (slugify(params.curso) === 'medicina') return NOT_FOUND_METADATA
  const found = await findGroup(params.curso)
  if (!found) return NOT_FOUND_METADATA

  const { edition, group } = found
  const title = courseAggregateTitle(group.name, edition)
  const description = courseAggregateDescription(group, edition)
  const canonical = courseAggregatePath(group.slug)

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: 'website', locale: 'pt_BR' },
    twitter: { card: 'summary_large_image', title, description },
  }
}

export default async function CourseAggregatePage({ params }: PageProps): Promise<JSX.Element> {
  const requested = slugify(params.curso)
  if (requested === 'medicina') permanentRedirect(MEDICINE_HUB_PATH)

  const found = await findGroup(params.curso)
  const detail = found && (await loadCourseGroupDetail(found.group.slug))
  if (!detail) notFound()

  const { edition, group } = detail
  const path = courseAggregatePath(group.slug)
  if (params.curso !== group.slug) permanentRedirect(path)

  const summary = summarizeGroup(group, edition)
  const faq = courseAggregateFaq(group, edition)
  const offers = sortByCutoffDesc(group.offers, edition)
  const thresholds = thresholdCounts(group, edition, SCORE_THRESHOLDS)
  const medians = medianByYear(group)
  const crumbs: Crumb[] = [
    { name: 'Simulador SISU', href: '/' },
    { name: 'Notas de corte por curso', href: COURSE_AGGREGATE_PATH },
    { name: group.name },
  ]

  return (
    <SeoShell crumbs={crumbs} currentPath={path}>
      <PageViewTracker />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd(faq)) }} />

      <section className={styles.hero} aria-labelledby="resumo">
        <h1 id="resumo">{courseAggregateHeading(group.name, edition)}</h1>
        <p className={styles.heroLead}>{courseAggregateAnswer(group, edition)}</p>
        <dl className={styles.stats}>
          <div className={styles.stat}>
            <dt>Ofertas</dt>
            <dd>{integer.format(summary.offers)}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Instituições</dt>
            <dd>{integer.format(summary.institutions)}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Estados</dt>
            <dd>{integer.format(summary.states)}</dd>
          </div>
          <div className={styles.stat}>
            <dt>Mediana</dt>
            <dd>{formatScore(summary.median)}</dd>
          </div>
        </dl>
        <div className={styles.heroActions}>
          <Link className={styles.cta} href="/">Simular {group.name} com as minhas notas</Link>
        </div>
      </section>

      <PlatformOffer position="curso" showPrice={false} />

      <section className={styles.card} aria-labelledby="ofertas">
        <h2 id="ofertas">Todas as ofertas de {group.name} no SISU {edition}</h2>
        <p>Ampla concorrência. Abra a oferta para ver todas as modalidades, os pesos e as notas mínimas.</p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className={styles.srOnly}>Ofertas de {group.name} com a nota de corte da ampla concorrência</caption>
            <thead>
              <tr>
                <th scope="col">Instituição</th>
                <th scope="col">Campus/Cidade</th>
                <th scope="col">Turno</th>
                <th scope="col" className={styles.num}>Corte {edition}</th>
                <th scope="col" className={styles.num}>Corte {edition - 1}</th>
                <th scope="col" className={styles.num}>Variação</th>
                <th scope="col">Pesos</th>
                <th scope="col">Simular</th>
              </tr>
            </thead>
            <tbody>
              {offers.map(offer => {
                const change = variation(offer, edition)
                const previous = offer.cutoffs[edition - 1]
                return (
                  <tr key={offer.course.code}>
                    <th scope="row">
                      <Link className={styles.link} href={coursePath(offer.course)}>
                        {institutionLabel(offer.course.university) ?? 'Instituição'}
                      </Link>
                    </th>
                    <td>{[offer.course.campus, offerPlaceOf(offer.course)].filter(Boolean).join(', ') || NO_DATA}</td>
                    <td>{offer.course.schedule || NO_DATA}</td>
                    <td className={styles.num}>{formatScore(offer.cutoffs[edition])}</td>
                    <td className={styles.num}>{previous === undefined ? NO_DATA : formatScore(previous)}</td>
                    <td className={styles.num}>{change === null ? NO_DATA : formatVariation(change)}</td>
                    <td>{formatWeights(offer.weights)}</td>
                    <td><Link className={styles.link} href={`/?courseCode=${offer.course.code}`}>Simular</Link></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="alcance">
        <h2 id="alcance">Com sua média ponderada, em quantas ofertas você passaria</h2>
        <p>
          Quantas ofertas de {group.name} tiveram nota de corte igual ou menor que cada média, no SISU {edition}. A média
          ponderada muda em cada oferta, porque os pesos mudam. Use o simulador para ver a sua nota em cada uma.
        </p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className={styles.srOnly}>Ofertas de {group.name} ao alcance de cada média ponderada</caption>
            <thead>
              <tr>
                <th scope="col">Média ponderada</th>
                <th scope="col" className={styles.num}>Ofertas alcançadas</th>
                <th scope="col" className={styles.num}>De um total de</th>
              </tr>
            </thead>
            <tbody>
              {thresholds.map(row => (
                <tr key={row.score}>
                  <th scope="row">{row.score}</th>
                  <td className={styles.num}>{integer.format(row.count)}</td>
                  <td className={styles.num}>{integer.format(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={styles.muted}>
          {thresholds.map(row => `${row.score}: ${integer.format(row.count)} de ${integer.format(row.total)}`).join(' · ')}
        </p>
      </section>

      {medians.length > 1 ? (
        <section className={styles.card} aria-labelledby="evolucao">
          <h2 id="evolucao">Evolução da mediana da nota de corte</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className={styles.srOnly}>Mediana da nota de corte de {group.name} por edição</caption>
              <thead>
                <tr>
                  <th scope="col">Edição</th>
                  <th scope="col" className={styles.num}>Mediana</th>
                  <th scope="col" className={styles.num}>Ofertas com nota</th>
                </tr>
              </thead>
              <tbody>
                {medians.map(row => (
                  <tr key={row.year}>
                    <th scope="row">{row.year}</th>
                    <td className={styles.num}>{formatScore(row.median)}</td>
                    <td className={styles.num}>{integer.format(row.offers)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.muted}>
            A quantidade de ofertas com nota muda de uma edição para outra, então compare as medianas com cautela.
          </p>
        </section>
      ) : null}

      <section className={styles.card} aria-labelledby="perguntas">
        <h2 id="perguntas">Perguntas frequentes sobre {group.name} no SISU</h2>
        <dl className={styles.faq}>
          {faq.map(item => (
            <div key={item.question}>
              <dt>{item.question}</dt>
              <dd>{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.card} aria-labelledby="fonte">
        <h2 id="fonte">De onde vêm estes números</h2>
        <p>
          As referências foram importadas e armazenadas pela XTRI, com a edição e a modalidade indicadas. A fonte oficial do SISU é{' '}
          <a className={styles.link} href="https://sisu.mec.gov.br/vagas" target="_blank" rel="noopener noreferrer">sisu.mec.gov.br</a>
          ; confira sempre o edital e o portal oficial antes de se inscrever.
        </p>
        <p>
          Veja também:{' '}
          <Link className={styles.link} href={WHERE_PASS_PATH}>Onde passo com sua nota</Link>
          {' · '}
          <Link className={styles.link} href={WAITLIST_PATH}>Lista de espera do SISU</Link>
          {' · '}
          <Link className={styles.link} href="/universidades">Universidades</Link>
        </p>
      </section>
    </SeoShell>
  )
}
