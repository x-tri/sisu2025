import { NextRequest, NextResponse } from 'next/server'
import { LEAD_SUCCESS_MESSAGE, MAX_LEAD_BODY_BYTES, parseLeadBody } from '@/lib/lead-validation'
import { clientIp, createRateLimiter } from '@/lib/rate-limit'
import { supabase } from '@/lib/supabase'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter(5, 10 * 60_000)

const success = () => NextResponse.json({ message: LEAD_SUCCESS_MESSAGE })

export async function POST(req: NextRequest) {
  if (!limiter.hit(clientIp(req.headers))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '600' } })
  }

  const length = Number(req.headers.get('content-length'))
  if (Number.isFinite(length) && length > MAX_LEAD_BODY_BYTES) {
    return NextResponse.json({ error: 'too_large' }, { status: 413 })
  }

  const parsed = parseLeadBody(await req.text())
  if (!parsed.ok) {
    if (parsed.error === 'honeypot') return success()
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.error === 'too_large' ? 413 : 400 },
    )
  }

  const { error } = await supabase.request('sisu_leads?select=id', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify(parsed.value),
  })
  // 23505: contato já cadastrado para o curso; não revelar ao usuário.
  if (error && !error.includes('23505')) {
    console.error('leads insert failed')
    return NextResponse.json({ error: 'save_failed' }, { status: 500 })
  }

  return success()
}
