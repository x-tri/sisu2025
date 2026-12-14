import { NextRequest, NextResponse } from 'next/server'
import { apnsConfig } from '@/lib/apns'
import { parseObject } from '@/lib/event-validation'
import { deliver, generalDevices } from '@/lib/push-store'
import { MAX_PUSH_BODY_BYTES, hasSecret, parseBroadcastBody } from '@/lib/push-validation'
import { readLimitedBody } from '@/lib/read-body'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * A general notice to every device that turned on "Avisos do SISU".
 * curl -X POST https://xtrisisu.com/api/push/broadcast -H "Authorization: Bearer $PUSH_ADMIN_SECRET" \
 *   -H 'Content-Type: application/json' -d '{"title":"…","body":"…","dry_run":true}'
 */
export async function POST(req: NextRequest) {
  if (!hasSecret(req.headers.get('authorization'), process.env.PUSH_ADMIN_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const config = apnsConfig()
  if (!config) return NextResponse.json({ error: 'apns_not_configured' }, { status: 503 })

  const raw = await readLimitedBody(req, MAX_PUSH_BODY_BYTES)
  if (raw === null) return NextResponse.json({ error: 'too_large' }, { status: 413 })
  const parsed = parseBroadcastBody(raw)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const dryRun = parseObject(raw)?.dry_run === true

  const devices = await generalDevices()
  if (dryRun) return NextResponse.json({ dry_run: true, devices: devices.length })

  const report = await deliver(config, devices.map(d => ({
    ...d, title: parsed.value.title, body: parsed.value.body, courseCode: parsed.value.course_code,
  })), `broadcast-${Date.now()}`)
  return NextResponse.json({ devices: devices.length, ...report })
}
