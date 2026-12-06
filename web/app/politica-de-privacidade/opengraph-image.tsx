import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from '@/lib/og-card'
import { staticOgPage } from '@/lib/og-pages'

const page = staticOgPage(
  'Política de privacidade e cookies',
  'privacidade',
  'XTRI SISU · LGPD',
  'Notas do ENEM no seu navegador, métricas anônimas sem cookies e avisos só com consentimento',
)

export const alt = page.alt
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image(): Promise<Response> {
  return renderOgCard(page.card)
}
