import type { Metadata } from 'next'
import Link from 'next/link'

import PageViewTracker from '@/components/PageViewTracker'
import SeoShell, { type Crumb } from '@/components/seo/SeoShell'
import styles from '@/components/seo/SeoShell.module.css'
import { WAITLIST_FAQ, WAITLIST_PATH, WAITLIST_TITLE } from '@/lib/course-aggregate'
import { faqJsonLd } from '@/lib/course-faq'
import { serializeJsonLd } from '@/lib/course-seo'

const DESCRIPTION = 'Entenda como funciona a lista de espera do SISU e use o simulador para escolher suas duas opções de curso.'

export const metadata: Metadata = {
  title: WAITLIST_TITLE,
  description: DESCRIPTION,
  alternates: { canonical: WAITLIST_PATH },
  openGraph: { title: WAITLIST_TITLE, description: DESCRIPTION, url: WAITLIST_PATH, type: 'website', locale: 'pt_BR' },
  twitter: { card: 'summary_large_image', title: WAITLIST_TITLE, description: DESCRIPTION },
}

const crumbs: Crumb[] = [
  { name: 'Simulador SISU', href: '/' },
  { name: 'Lista de espera do SISU' },
]

export default function WaitlistPage(): JSX.Element {
  return (
    <SeoShell crumbs={crumbs} currentPath={WAITLIST_PATH}>
      <PageViewTracker />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd(WAITLIST_FAQ)) }} />

      <section className={styles.hero}>
        <h1>{WAITLIST_TITLE}</h1>
      </section>

      <section className={styles.card} aria-labelledby="como-funciona">
        <h2 id="como-funciona">Como funciona</h2>
        <p>
          No SISU você escolhe até duas opções de curso. As regras da lista de espera, o prazo e a forma de participar
          estão no edital do MEC.
        </p>
      </section>

      <section className={styles.card} aria-labelledby="quando">
        <h2 id="quando">Quando acontece</h2>
        <p>
          O calendário oficial do SISU é divulgado no edital do MEC. Consulte as datas, os prazos e os procedimentos em{' '}
          <a className={styles.link} href="https://sisu.mec.gov.br" target="_blank" rel="noopener noreferrer">sisu.mec.gov.br</a>.
        </p>
      </section>

      <section className={styles.card} aria-labelledby="opcoes">
        <h2 id="opcoes">Como usar o simulador para escolher suas duas opções</h2>
        <p>
          Informe suas notas no simulador e veja a sua média ponderada em cada oferta, comparada com a nota de corte da
          edição anterior. Uma boa estratégia é usar a 1ª opção para o curso mais disputado que ainda está ao seu alcance e
          a 2ª opção para uma oferta em que a sua média fica acima da nota de corte. Nenhuma nota de corte garante vaga na
          edição seguinte.
        </p>
        <div className={styles.heroActions}>
          <Link className={styles.cta} href="/">Simular com as minhas notas</Link>
        </div>
      </section>

      <section className={styles.card} aria-labelledby="perguntas">
        <h2 id="perguntas">Perguntas frequentes sobre a lista de espera</h2>
        <dl className={styles.faq}>
          {WAITLIST_FAQ.map(item => (
            <div key={item.question}>
              <dt>{item.question}</dt>
              <dd>{item.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.card}>
        <p>
          Fonte oficial:{' '}
          <a className={styles.link} href="https://sisu.mec.gov.br" target="_blank" rel="noopener noreferrer">sisu.mec.gov.br</a>.
        </p>
      </section>
    </SeoShell>
  )
}
