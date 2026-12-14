import { NextRequest, NextResponse } from 'next/server'
import { MAX_PUSH_BODY_BYTES, parsePushDeviceBody } from '@/lib/push-validation'
import { saveDevice } from '@/lib/push-store'
import { clientIp, createRateLimiter } from '@/lib/rate-limit'
import { readLimitedBody } from '@/lib/read-body'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter(30, 60_000)

/** An app's whole push state (iOS or Android): token, platform, environment, followed courses, general alerts. */
export async function POST(req: NextRequest) {
  if (!limiter.hit(clientIp(req.headers))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '60' } })
  }

  const body = await readLimitedBody(req, MAX_PUSH_BODY_BYTES)
  if (body === null) return NextResponse.json({ error: 'too_large' }, { status: 413 })

  const parsed = parsePushDeviceBody(body)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const error = await saveDevice(parsed.value)
  if (error) {
    console.error('push device save failed')
    return NextResponse.json({ error: 'save_failed' }, { status: 500 })
  }
  return new NextResponse(null, { status: 204 })
}
