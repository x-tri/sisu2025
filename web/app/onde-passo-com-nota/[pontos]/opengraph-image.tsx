import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from '@/lib/og-card'
import { wherePassOgPage } from '@/lib/og-pages'

interface ImageProps {
  params: { pontos: string }
}

export async function generateImageMetadata({ params }: ImageProps) {
  const { alt } = await wherePassOgPage(params.pontos)
  return [{ id: 'og', alt, size: OG_SIZE, contentType: OG_CONTENT_TYPE }]
}

export default async function Image({ params }: ImageProps): Promise<Response> {
  return renderOgCard((await wherePassOgPage(params.pontos)).card)
}
