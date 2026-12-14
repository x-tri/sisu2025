import { createPrivateKey, sign } from 'node:crypto'

import type { PushPayload, SendResult } from '@/lib/apns'

// Firebase Cloud Messaging, HTTP v1, for the Android app. Env: FCM_SERVICE_ACCOUNT, the JSON key of
// a Google service account with the "Firebase Cloud Messaging API Admin" role (raw JSON or base64).
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging'
const ACCESS_TTL_MS = 50 * 60 * 1000  // Google's access tokens last an hour
const CONCURRENCY = 20

export interface FcmConfig {
  projectId: string
  clientEmail: string
  privateKey: string
}

export function fcmConfig(env: Record<string, string | undefined> = process.env): FcmConfig | null {
  const raw = env.FCM_SERVICE_ACCOUNT?.trim()
  if (!raw) return null
  try {
    const json = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'))
    if (!json.project_id || !json.client_email || !json.private_key) return null
    return { projectId: json.project_id, clientEmail: json.client_email, privateKey: json.private_key }
  } catch {
    return null
  }
}

const base64url = (input: Buffer | string) => Buffer.from(input).toString('base64url')

/** The RS256 assertion exchanged for an OAuth access token (service-account flow). */
export function serviceAssertion(config: FcmConfig, nowSeconds = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64url(JSON.stringify({
    iss: config.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: nowSeconds, exp: nowSeconds + 3600,
  }))
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), createPrivateKey(config.privateKey))
  return `${header}.${claims}.${base64url(signature)}`
}

let cached: { token: string; email: string; expiresAt: number } | null = null

async function accessToken(config: FcmConfig): Promise<string> {
  if (cached && cached.email === config.clientEmail && cached.expiresAt > Date.now()) return cached.token
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: serviceAssertion(config),
    }),
  })
  if (!response.ok) throw new Error(`fcm oauth: HTTP ${response.status}`)
  const { access_token: token } = await response.json() as { access_token: string }
  cached = { token, email: config.clientEmail, expiresAt: Date.now() + ACCESS_TTL_MS }
  return token
}

/** The v1 message: shown by Android itself in the background, by the app's service in the foreground. */
export function fcmMessage(token: string, message: PushPayload) {
  return {
    message: {
      token,
      notification: { title: message.title, body: message.body },
      // FCM data values must be strings; the app reads course_code to open the course.
      data: { title: message.title, body: message.body, ...(message.courseCode ? { course_code: String(message.courseCode) } : {}) },
      android: {
        priority: 'HIGH',
        ...(message.collapseId ? { collapse_key: message.collapseId.slice(0, 64) } : {}),
        notification: {
          channel_id: 'sisu',
          // The same tag replaces the course's previous notification, like apns-collapse-id.
          ...(message.collapseId ? { tag: message.collapseId.slice(0, 64) } : {}),
        },
      },
    },
  }
}

/** A token FCM says will never work again: delete it. */
export function isDeadFcmToken(result: SendResult): boolean {
  return result.status === 404 || result.reason === 'UNREGISTERED'
}

async function sendOne(config: FcmConfig, bearer: string, token: string, message: PushPayload): Promise<SendResult> {
  try {
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${config.projectId}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
      body: JSON.stringify(fcmMessage(token, message)),
      signal: AbortSignal.timeout(15_000),
    })
    if (response.ok) return { token, status: 200 }
    let reason: string | undefined
    try {
      const body = await response.json() as { error?: { status?: string; details?: Array<{ errorCode?: string }> } }
      reason = body.error?.details?.find(d => d.errorCode)?.errorCode ?? body.error?.status
    } catch { reason = undefined }
    return { token, status: response.status, reason }
  } catch (error) {
    return { token, status: 0, reason: String(error) }
  }
}

/** Sends one message to many FCM tokens (v1 has no batch endpoint, so a few at a time). */
export async function sendToFcmTokens(config: FcmConfig, tokens: string[], message: PushPayload): Promise<SendResult[]> {
  if (tokens.length === 0) return []
  const bearer = await accessToken(config)
  const results: SendResult[] = []
  for (let i = 0; i < tokens.length; i += CONCURRENCY) {
    const batch = tokens.slice(i, i + CONCURRENCY)
    results.push(...await Promise.all(batch.map(t => sendOne(config, bearer, t, message))))
  }
  return results
}
