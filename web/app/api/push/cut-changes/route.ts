import { NextRequest, NextResponse } from 'next/server'
import { apnsConfig } from '@/lib/apns'
import { planCutChanges } from '@/lib/push-plan'
import { deliver, followingDevices, latestCuts, saveSnapshots, snapshots } from '@/lib/push-store'
import { hasSecret } from '@/lib/push-validation'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 300

let running = false

/**
 * Compares the ampla concorrência cut score of every followed course with the last one
 * announced, and tells the students who follow it. Called by execution/quick_sync.py after
 * each sync (or by a cron); calling it twice announces nothing new.
 */
export async function POST(req: NextRequest) {
  if (!hasSecret(req.headers.get('authorization'), process.env.PUSH_ADMIN_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const config = apnsConfig()
  if (!config) return NextResponse.json({ error: 'apns_not_configured' }, { status: 503 })
  if (running) return NextResponse.json({ error: 'already_running' }, { status: 409 })

  running = true
  try {
    const devices = await followingDevices()
    const codes = Array.from(new Set(devices.flatMap(d => d.courses)))
    if (codes.length === 0) return NextResponse.json({ devices: 0, courses: 0, changed: 0, sent: 0 })

    const [cuts, previous] = await Promise.all([latestCuts(codes), snapshots(codes)])
    const { pushes, changed } = planCutChanges(devices, cuts, previous)
    const report = await deliver(config, pushes)
    // Saved after sending: a crash mid-send repeats a push rather than losing one.
    await saveSnapshots(cuts)
    return NextResponse.json({ devices: devices.length, courses: codes.length, changed: changed.length, ...report })
  } catch (error) {
    console.error('push cut-changes failed', String(error))
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  } finally {
    running = false
  }
}
