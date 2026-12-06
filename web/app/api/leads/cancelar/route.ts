import { NextRequest, NextResponse } from 'next/server'
import { CANCEL_SUCCESS_MESSAGE, MAX_LEAD_BODY_BYTES, parseCancelBody } from '@/lib/lead-validation'
import { clientIp, createRateLimiter } from '@/lib/rate-limit'
import { readLimitedBody } from '@/lib/read-body'
import { supabase } from '@/lib/supabase'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const limiter = createRateLimiter(5, 10 * 60_000)

// Resposta idêntica com ou sem linhas afetadas, para não revelar quem está na base.
const success = () => NextResponse.json({ message: CANCEL_SUCCESS_MESSAGE })

export async function POST(req: NextRequest) {
  if (!limiter.hit(clientIp(req.headers))) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '600' } })
  }

  const body = await readLimitedBody(req, MAX_LEAD_BODY_BYTES)
  if (body === null) return NextResponse.json({ error: 'too_large' }, { status: 413 })

  const parsed = parseCancelBody(body)
  if (!parsed.ok) {
    if (parsed.error === 'honeypot') return success()
    return NextResponse.json(
      { error: parsed.error },
      { status: parsed.error === 'too_large' ? 413 : 400 },
    )
  }

  const { column, value } = parsed.value
  const { error } = await supabase.request(
    `sisu_leads?${column}=eq.${encodeURIComponent(value)}&revoked_at=is.null&select=id`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ revoked_at: new Date().toISOString(), nome: null, course_label: null, gap: null }),
    },
  )
  if (error) {
    console.error('leads revoke failed')
    return NextResponse.json({ error: 'save_failed' }, { status: 500 })
  }

  return success()
}
