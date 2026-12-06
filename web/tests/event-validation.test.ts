import assert from 'node:assert/strict'
import test from 'node:test'

import { EVENT_NAMES, parseEventBody } from '../lib/event-validation'

const SID = '3f2b8c1e-5a4d-4e6f-9b0a-1c2d3e4f5a6b'
const base = { session_id: SID, event: 'page_view', path: '/nota-de-corte/medicina' }
const parse = (body: unknown) => parseEventBody(JSON.stringify(body))
const rejects = (body: unknown) => assert.equal(parse(body).ok, false)

test('aceita cada um dos 7 eventos', () => {
  assert.equal(EVENT_NAMES.length, 7)
  for (const event of EVENT_NAMES) {
    const result = parse({ ...base, event })
    assert.equal(result.ok, true, event)
  }
})

test('normaliza campos opcionais', () => {
  const result = parse({
    ...base, event: 'result_gap', course_code: 12345, position: 'resultado_falta',
    gap: -69.8649, utm_source: 'xtrisisu', utm_medium: '', utm_campaign: 'oferta_plataforma',
  })
  assert.ok(result.ok)
  assert.deepEqual(result.value, {
    ...base, event: 'result_gap', course_code: 12345, position: 'resultado_falta', gap: -69.86,
    utm_source: 'xtrisisu', utm_medium: null, utm_campaign: 'oferta_plataforma',
  })
  const minimal = parse(base)
  assert.ok(minimal.ok)
  assert.equal(minimal.value.course_code, null)
  assert.equal(minimal.value.gap, null)
})

test('rejeita entradas inválidas', () => {
  rejects({ ...base, event: 'hack' })
  rejects({ ...base, session_id: 'abc' })
  rejects({ ...base, session_id: SID.toUpperCase() })
  rejects({ ...base, path: '/a?x=1' })
  rejects({ ...base, path: '/a#b' })
  rejects({ ...base, path: 'a' })
  rejects({ ...base, path: `/${'a'.repeat(200)}` })
  rejects({ ...base, course_code: 0 })
  rejects({ ...base, course_code: 100_000_000 })
  rejects({ ...base, course_code: 1.5 })
  rejects({ ...base, gap: 2001 })
  rejects({ ...base, gap: -2001 })
  rejects({ ...base, gap: 'x' })
  rejects({ ...base, position: 'Has Space' })
  rejects({ ...base, utm_source: 'a'.repeat(101) })
  rejects({ ...base, utm_source: '<script>' })
  assert.deepEqual(parseEventBody('{nope'), { ok: false, error: 'invalid_json' })
  assert.deepEqual(parseEventBody('[]'), { ok: false, error: 'invalid_json' })
})

test('rejeita gap não finito (NaN e Infinity chegam como null no JSON, então valida o tipo)', () => {
  assert.equal(parseEventBody('{"session_id":"' + SID + '","event":"page_view","path":"/","gap":1e999}').ok, false)
})

test('corpo acima de 2048 bytes é too_large', () => {
  const raw = JSON.stringify({ ...base, pad: 'x'.repeat(2100) })
  assert.deepEqual(parseEventBody(raw), { ok: false, error: 'too_large' })
})

test('chaves desconhecidas não passam para a linha', () => {
  const result = parse({ ...base, ip: '1.2.3.4', email: 'a@b.co' })
  assert.ok(result.ok)
  assert.deepEqual(Object.keys(result.value).sort(), [
    'course_code', 'event', 'gap', 'path', 'position', 'session_id',
    'utm_campaign', 'utm_medium', 'utm_source',
  ])
})
