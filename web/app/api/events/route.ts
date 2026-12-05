import { NextRequest, NextResponse } from 'next/server'
import { MAX_EVENT_BODY_BYTES, parseEventBody } from '@/lib/event-validation'
import { clientIp, createRateLimiter } from '@/lib/rate-limit'
import { supabase } from '@/lib/supabase'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter(60, 60_000)

export async function POST(req: NextRequest) {
  if (!limiter.hit(clientIp(req.headers))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '60' } })
  }

  const length = Number(req.headers.get('content-length'))
  if (Number.isFinite(length) && length > MAX_EVENT_BODY_BYTES) {
    return NextResponse.json({ error: 'too_large' }, { status: 413 })
  }

  const parsed = parseEventBody(await req.text())
  if (!parsed.ok) {
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.error === 'too_large' ? 413 : 400 },
    )
  }

  const { error } = await supabase.request('funnel_events?select=id', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(parsed.value),
  })
  if (error) {
    console.error('events insert failed')
    return NextResponse.json({ error: 'save_failed' }, { status: 500 })
  }

  return new NextResponse(null, { status: 204 })
}
