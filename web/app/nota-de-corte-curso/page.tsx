import type { Metadata } from 'next'
import Link from 'next/link'

import PageViewTracker from '@/components/PageViewTracker'
import SeoShell, { type Crumb } from '@/components/seo/SeoShell'
import styles from '@/components/seo/SeoShell.module.css'
import { COURSE_AGGREGATE_PATH, courseAggregatePath, eligibleGroups } from '@/lib/course-aggregate'
import { loadCourseGroups } from '@/lib/course-page-data'
import { MEDICINE_HUB_PATH } from '@/lib/medicine-seo'

// Rendered on demand so the build never needs the database; the data fetches carry their own revalidate window.
export const dynamic = 'force-dynamic'

const TITLE = 'Nota de corte por curso no SISU: cursos com mais ofertas'
const DESCRIPTION = 'Escolha um curso e veja a nota de corte da ampla concorrência em todas as instituições do SISU, com maior, mediana e menor nota.'

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: COURSE_AGGREGATE_PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: COURSE_AGGREGATE_PATH, type: 'website', locale: 'pt_BR' },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
}

const integer = new Intl.NumberFormat('pt-BR')

export default async function CourseAggregateIndexPage(): Promise<JSX.Element> {
  const loaded = await loadCourseGroups()
  const groups = loaded ? eligibleGroups(loaded.groups) : []
  const medicine = loaded?.groups.find(group => group.slug === 'medicina')
  const crumbs: Crumb[] = [
    { name: 'Simulador SISU', href: '/' },
    { name: 'Notas de corte por curso' },
  ]

  return (
    <SeoShell crumbs={crumbs} currentPath={COURSE_AGGREGATE_PATH}>
      <PageViewTracker />
      <section className={styles.hero}>
        <h1>{TITLE}</h1>
        <p className={styles.heroLead}>
          Cada curso reúne as ofertas de todas as instituições, com a nota de corte da ampla concorrência
          {loaded ? ` no SISU ${loaded.edition}` : ''}.
        </p>
      </section>

      <section className={styles.card} aria-labelledby="cursos">
        <h2 id="cursos">Cursos</h2>
        {groups.length > 0 ? (
          <ul className={styles.linkList}>
            <li>
              <Link className={styles.link} href={MEDICINE_HUB_PATH}>Medicina</Link>
              {medicine ? <span className={styles.muted}> · {integer.format(medicine.offers.length)} ofertas</span> : null}
            </li>
            {groups.map(group => (
              <li key={group.slug}>
                <Link className={styles.link} href={courseAggregatePath(group.slug)}>{group.name}</Link>
                <span className={styles.muted}> · {integer.format(group.offers.length)} ofertas</span>
              </li>
            ))}
          </ul>
        ) : (
          <p>Os cursos estarão disponíveis assim que houver notas de corte na base.</p>
        )}
      </section>
    </SeoShell>
  )
}
