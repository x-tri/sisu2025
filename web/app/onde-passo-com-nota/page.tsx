import type { Metadata } from 'next'
import Link from 'next/link'

import PageViewTracker from '@/components/PageViewTracker'
import SeoShell, { type Crumb } from '@/components/seo/SeoShell'
import styles from '@/components/seo/SeoShell.module.css'
import { WHERE_PASS_PATH, WHERE_PASS_SCORES } from '@/lib/course-aggregate'

const H1 = 'Onde passo com a minha nota do ENEM no SISU'
const DESCRIPTION = 'Escolha uma média ponderada e veja em quais cursos e ofertas a nota de corte da ampla concorrência do SISU foi igual ou menor.'

export const metadata: Metadata = {
  title: H1,
  description: DESCRIPTION,
  alternates: { canonical: WHERE_PASS_PATH },
  openGraph: { title: H1, description: DESCRIPTION, url: WHERE_PASS_PATH, type: 'website', locale: 'pt_BR' },
  twitter: { card: 'summary_large_image', title: H1, description: DESCRIPTION },
}

export default function WherePassIndexPage(): JSX.Element {
  const crumbs: Crumb[] = [
    { name: 'Simulador SISU', href: '/' },
    { name: 'Onde passo com sua nota' },
  ]

  return (
    <SeoShell crumbs={crumbs} currentPath={WHERE_PASS_PATH}>
      <PageViewTracker />
      <section className={styles.hero}>
        <h1>{H1}</h1>
        <p className={styles.heroLead}>Escolha a sua média ponderada para ver os cursos com nota de corte ao seu alcance.</p>
      </section>
      <section className={styles.card} aria-labelledby="notas">
        <h2 id="notas">Escolha sua nota</h2>
        <ul className={styles.linkList}>
          {WHERE_PASS_SCORES.map(score => (
            <li key={score}>
              <Link className={styles.link} href={`${WHERE_PASS_PATH}/${score}`}>Onde passo com {score} pontos no ENEM</Link>
            </li>
          ))}
        </ul>
      </section>
    </SeoShell>
  )
}
