import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from '@/lib/og-card'
import { courseAggregateOgPage } from '@/lib/og-pages'

interface ImageProps {
  params: { curso: string }
}

export async function generateImageMetadata({ params }: ImageProps) {
  const { alt } = await courseAggregateOgPage(params.curso)
  return [{ id: 'og', alt, size: OG_SIZE, contentType: OG_CONTENT_TYPE }]
}

export default async function Image({ params }: ImageProps): Promise<Response> {
  return renderOgCard((await courseAggregateOgPage(params.curso)).card)
}
