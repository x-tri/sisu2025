import type { Metadata } from 'next'
import Link from 'next/link'

import CancelLeadForm from '@/components/CancelLeadForm'
import SeoShell, { type Crumb } from '@/components/seo/SeoShell'
import styles from '@/components/seo/SeoShell.module.css'

const PATH = '/cancelar-avisos'
const CRUMBS: Crumb[] = [{ name: 'Simulador SISU', href: '/' }, { name: 'Cancelar avisos' }]

export const metadata: Metadata = {
  title: 'Cancelar avisos',
  description: 'Cancele os avisos do SISU por WhatsApp ou e-mail da XTRI.',
  alternates: { canonical: PATH },
  robots: { index: false, follow: true },
}

export default function CancelPage(): JSX.Element {
  return (
    <SeoShell crumbs={CRUMBS} currentPath={PATH}>
      <section className={styles.hero}>
        <h1>Cancelar avisos</h1>
        <p className={styles.heroMeta}>
          Informe o WhatsApp ou o e-mail que você cadastrou e paramos de enviar os avisos. Você também pode
          responder SAIR na mensagem ou escrever para <a href="mailto:contato@xtri.online">contato@xtri.online</a>.
        </p>
      </section>
      <section className={styles.card} aria-label="Formulário de cancelamento">
        <CancelLeadForm />
        <p>
          Veja a <Link href="/politica-de-privacidade">política de privacidade</Link>.
        </p>
      </section>
    </SeoShell>
  )
}
