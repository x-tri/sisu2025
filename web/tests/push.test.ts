import assert from 'node:assert/strict'
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import test from 'node:test'

import { apnsConfig, apsPayload, isDeadToken, providerToken } from '../lib/apns'
import { describeChange, planCutChanges, type CourseCut } from '../lib/push-plan'
import {
  MAX_FOLLOWED_COURSES, cutChangeMessage, hasSecret, parseBroadcastBody, parsePushDeviceBody,
} from '../lib/push-validation'

const TOKEN = 'ab'.repeat(32)
const device = (body: unknown) => parsePushDeviceBody(JSON.stringify(body))

test('aceita o estado completo do aparelho e normaliza os cursos', () => {
  const result = device({ token: TOKEN.toUpperCase(), environment: 'production', courses: [30, 10, 30], general: true })
  assert.ok(result.ok)
  assert.deepEqual(result.value, { token: TOKEN, environment: 'production', courses: [10, 30], general: true })
})

test('recusa token, ambiente, cursos e opt-in inválidos', () => {
  const base = { token: TOKEN, environment: 'sandbox', courses: [], general: false }
  assert.equal(device(base).ok, true)
  for (const bad of [
    { ...base, token: 'xyz' }, { ...base, token: 'ab'.repeat(10) }, { ...base, environment: 'dev' },
    { ...base, courses: [1.5] }, { ...base, courses: ['1'] }, { ...base, courses: null },
    { ...base, courses: Array.from({ length: MAX_FOLLOWED_COURSES + 1 }, (_, i) => i + 1) },
    { ...base, general: 'sim' }, [],
  ]) assert.equal(device(bad).ok, false, JSON.stringify(bad).slice(0, 80))
  assert.equal(parsePushDeviceBody('{').ok, false)
})

test('aviso geral exige título e texto curtos', () => {
  assert.ok(parseBroadcastBody(JSON.stringify({ title: 'Inscrições abertas', body: 'Vai lá!' })).ok)
  assert.equal(parseBroadcastBody(JSON.stringify({ title: '', body: 'x' })).ok, false)
  assert.equal(parseBroadcastBody(JSON.stringify({ title: 'x', body: 'y'.repeat(301) })).ok, false)
  assert.equal(parseBroadcastBody(JSON.stringify({ title: 'x', body: 'y', course_code: -1 })).ok, false)
})

test('o segredo das rotas de envio confere exatamente', () => {
  const secret = 's'.repeat(32)
  assert.equal(hasSecret(`Bearer ${secret}`, secret), true)
  assert.equal(hasSecret(`Bearer ${secret}x`, secret), false)
  assert.equal(hasSecret(secret, secret), false)
  assert.equal(hasSecret(null, secret), false)
  assert.equal(hasSecret('Bearer curto', 'curto'), false)  // segredo fraco nunca libera
  assert.equal(hasSecret('Bearer ', undefined), false)
})

test('o token do provedor é um JWT ES256 que a chave pública valida', () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()
  const config = apnsConfig({ APNS_KEY_ID: 'ABC123DEFG', APNS_TEAM_ID: '8469K65SD5', APNS_PRIVATE_KEY: pem.replace(/\n/g, '\\n') })
  assert.ok(config)
  assert.equal(config.topic, 'com.xtri.sisu')
  const jwt = providerToken(config, 1_700_000_000)
  const [header, claims, signature] = jwt.split('.')
  assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url').toString()), { alg: 'ES256', kid: 'ABC123DEFG' })
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url').toString()), { iss: '8469K65SD5', iat: 1_700_000_000 })
  const ok = verify('sha256', Buffer.from(`${header}.${claims}`),
    { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url'))
  assert.equal(ok, true)
  assert.equal(apnsConfig({}), null)
})

test('payload e tokens mortos', () => {
  assert.deepEqual(JSON.parse(apsPayload({ title: 'T', body: 'B', courseCode: 42 })),
    { aps: { alert: { title: 'T', body: 'B' }, sound: 'default' }, course_code: 42 })
  assert.equal('course_code' in JSON.parse(apsPayload({ title: 'T', body: 'B' })), false)
  assert.equal(isDeadToken({ token: TOKEN, status: 410 }), true)
  assert.equal(isDeadToken({ token: TOKEN, status: 400, reason: 'BadDeviceToken' }), true)
  assert.equal(isDeadToken({ token: TOKEN, status: 429, reason: 'TooManyRequests' }), false)
})

const medicina: CourseCut = { code: 1, name: 'Medicina', university: 'UFX', year: 2027, cut: 812.4 }
const direito: CourseCut = { code: 2, name: 'Direito', university: null, year: 2027, cut: 700 }

test('mensagem de mudança de corte em notação brasileira, sem nota do aluno', () => {
  assert.deepEqual(cutChangeMessage(medicina, 810, 812.4), {
    title: 'Medicina – UFX',
    body: 'A nota de corte da ampla concorrência subiu para 812,40 (+2,40). Toque para ver se você passaria.',
  })
  assert.match(cutChangeMessage(direito, 701.5, 700).body, /caiu para 700,00 \(−1,50\)/)
})

test('primeira vez guarda sem avisar; mesma nota não avisa; nova edição avisa', () => {
  assert.equal(describeChange(medicina, undefined), null)
  assert.equal(describeChange(medicina, { course_code: 1, year: 2027, cut_score: 812.4 }), null)
  assert.equal(describeChange(medicina, { course_code: 1, year: 2028, cut_score: 700 }), null)
  assert.match(describeChange(medicina, { course_code: 1, year: 2026, cut_score: 790 })!.body, /SISU 2027.*812,40/)
})

test('um push por aparelho por rodada', () => {
  const devices = [
    { token: 'a', environment: 'production' as const, courses: [1] },
    { token: 'b', environment: 'sandbox' as const, courses: [1, 2] },
    { token: 'c', environment: 'production' as const, courses: [3] },
  ]
  const { pushes, changed } = planCutChanges(devices, [medicina, direito], [
    { course_code: 1, year: 2027, cut_score: 810 }, { course_code: 2, year: 2027, cut_score: 701 },
  ])
  assert.deepEqual(changed.sort(), [1, 2])
  assert.equal(pushes.length, 2)
  assert.equal(pushes[0].courseCode, 1)
  assert.equal(pushes[1].courseCode, null)
  assert.match(pushes[1].body, /^2 cursos/)
})
