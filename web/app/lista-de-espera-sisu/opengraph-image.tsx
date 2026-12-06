import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from '@/lib/og-card'
import { waitlistOgPage } from '@/lib/og-pages'

export const alt = waitlistOgPage().alt
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE

export default function Image(): Promise<Response> {
  return renderOgCard(waitlistOgPage().card)
}
