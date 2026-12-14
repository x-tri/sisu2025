import { createPrivateKey, sign } from 'node:crypto'
import http2 from 'node:http2'

import type { PushEnvironment } from '@/lib/push-validation'

// APNs direct, token-based (.p8). Apple takes only HTTP/2, which fetch does not speak,
// so this uses node:http2. Env: APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY (the .p8 text,
// "\n" escapes allowed) and APNS_TOPIC (the bundle id).
const HOSTS: Record<PushEnvironment, string> = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
}
const TOKEN_TTL_MS = 45 * 60 * 1000  // Apple refuses tokens older than an hour and refreshes faster than 20 min
const CONCURRENCY = 50

export interface ApnsConfig {
  keyId: string
  teamId: string
  privateKey: string
  topic: string
}

export interface PushPayload {
  title: string
  body: string
  courseCode?: number | null
  /** Notifications with the same id replace each other on the phone. */
  collapseId?: string
}

export interface SendResult {
  token: string
  status: number
  reason?: string
}

export function apnsConfig(env: Record<string, string | undefined> = process.env): ApnsConfig | null {
  const { APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY } = env
  if (!APNS_KEY_ID || !APNS_TEAM_ID || !APNS_PRIVATE_KEY) return null
  return {
    keyId: APNS_KEY_ID,
    teamId: APNS_TEAM_ID,
    privateKey: APNS_PRIVATE_KEY.replace(/\\n/g, '\n'),
    topic: env.APNS_TOPIC || 'com.xtri.sisu',
  }
}

const base64url = (input: Buffer | string) => Buffer.from(input).toString('base64url')

/** The ES256 provider token Apple expects in the authorization header. */
export function providerToken(config: ApnsConfig, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: config.keyId }))
  const claims = base64url(JSON.stringify({ iss: config.teamId, iat: nowSeconds }))
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), {
    key: createPrivateKey(config.privateKey),
    dsaEncoding: 'ieee-p1363',
  })
  return `${header}.${claims}.${base64url(signature)}`
}

let cached: { token: string; keyId: string; expiresAt: number } | null = null

function currentToken(config: ApnsConfig): string {
  if (!cached || cached.keyId !== config.keyId || cached.expiresAt <= Date.now()) {
    cached = { token: providerToken(config), keyId: config.keyId, expiresAt: Date.now() + TOKEN_TTL_MS }
  }
  return cached.token
}

export function apsPayload(message: PushPayload): string {
  return JSON.stringify({
    aps: { alert: { title: message.title, body: message.body }, sound: 'default' },
    ...(message.courseCode ? { course_code: message.courseCode } : {}),
  })
}

/** A token APNs says will never work again: delete it. */
export function isDeadToken(result: SendResult): boolean {
  return result.status === 410 ||
    (result.status === 400 && (result.reason === 'BadDeviceToken' || result.reason === 'DeviceTokenNotForTopic'))
}

function sendOne(
  session: http2.ClientHttp2Session,
  config: ApnsConfig,
  token: string,
  body: string,
  collapseId?: string,
): Promise<SendResult> {
  return new Promise(resolve => {
    const headers: http2.OutgoingHttpHeaders = {
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      authorization: `bearer ${currentToken(config)}`,
      'apns-topic': config.topic,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json',
    }
    if (collapseId) headers['apns-collapse-id'] = collapseId.slice(0, 64)

    const request = session.request(headers)
    let status = 0
    let data = ''
    request.setEncoding('utf8')
    request.setTimeout(15_000, () => request.close(http2.constants.NGHTTP2_CANCEL))
    request.on('response', h => { status = Number(h[':status']) })
    request.on('data', chunk => { data += chunk })
    request.on('end', () => {
      let reason: string | undefined
      try { reason = data ? JSON.parse(data).reason : undefined } catch { reason = undefined }
      resolve({ token, status, reason })
    })
    request.on('error', error => resolve({ token, status: 0, reason: String(error) }))
    request.end(body)
  })
}

/** Sends one message to many tokens of one environment over a single HTTP/2 connection. */
export async function sendToTokens(
  config: ApnsConfig,
  environment: PushEnvironment,
  tokens: string[],
  message: PushPayload,
): Promise<SendResult[]> {
  if (tokens.length === 0) return []
  const session = http2.connect(HOSTS[environment])
  session.on('error', () => { /* each request reports its own failure */ })
  const body = apsPayload(message)
  const results: SendResult[] = []
  try {
    for (let i = 0; i < tokens.length; i += CONCURRENCY) {
      const batch = tokens.slice(i, i + CONCURRENCY)
      results.push(...await Promise.all(batch.map(t => sendOne(session, config, t, body, message.collapseId))))
    }
  } finally {
    session.close()
  }
  return results
}
