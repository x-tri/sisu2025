import assert from 'node:assert/strict'
import test from 'node:test'

import { NextRequest } from 'next/server'

import { POST as postEvent } from '../app/api/events/route'
import { POST as postLead } from '../app/api/leads/route'
import { supabase } from '../lib/supabase'

const SID = '3f2b8c1e-5a4d-4e6f-9b0a-1c2d3e4f5a6b'
const EVENT = { session_id: SID, event: 'page_view', path: '/' }
const LEAD_SUCCESS = { message: 'Pronto! Você vai receber os avisos do seu curso.' }

let nextIp = 0
const freshIp = () => `10.0.0.${++nextIp}`

function post(url: string, body: unknown, ip: string): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'x-forwarded-for': `${ip}, 10.9.9.9`, 'content-type': 'text/plain' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

test('POST /api/events válido grava sem IP e responde 204', async context => {
  const calls: Array<{ endpoint: string; options: RequestInit }> = []
  context.mock.method(supabase, 'request', async (endpoint: string, options: RequestInit) => {
    calls.push({ endpoint, options })
    return { data: [{ id: 1 }], error: null }
  })
  const ip = freshIp()

  const response = await postEvent(post('/api/events', EVENT, ip))

  assert.equal(response.status, 204)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].endpoint, 'funnel_events?select=id')
  assert.equal((calls[0].options.headers as Record<string, string>).Prefer, 'return=representation')
  assert.ok(!String(calls[0].options.body).includes(ip))
})

test('POST /api/events inválido dá 400, grande dá 413, falha do banco dá 500', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({ data: null, error: 'boom' }))
  context.mock.method(console, 'error', () => {})

  const invalid = await postEvent(post('/api/events', { ...EVENT, event: 'x' }, freshIp()))
  assert.equal(invalid.status, 400)

  const big = await postEvent(post('/api/events', JSON.stringify({ ...EVENT, pad: 'x'.repeat(3000) }), freshIp()))
  assert.equal(big.status, 413)
  assert.equal(request.mock.callCount(), 0)

  const failed = await postEvent(post('/api/events', EVENT, freshIp()))
  assert.equal(failed.status, 500)
})

test('o 61º evento do mesmo IP em um minuto dá 429', async context => {
  context.mock.method(supabase, 'request', async () => ({ data: [{ id: 1 }], error: null }))
  const ip = freshIp()
  for (let i = 0; i < 60; i++) {
    assert.equal((await postEvent(post('/api/events', EVENT, ip))).status, 204)
  }
  const limited = await postEvent(post('/api/events', EVENT, ip))
  assert.equal(limited.status, 429)
  assert.equal(limited.headers.get('retry-after'), '60')
})

const LEAD = { whatsapp: '(67) 99999-1234', consent: true, course_code: 12345, website: '' }

test('POST /api/leads grava e responde com a mensagem de sucesso', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({ data: [{ id: 1 }], error: null }))
  const response = await postLead(post('/api/leads', LEAD, freshIp()))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), LEAD_SUCCESS)
  assert.equal(request.mock.calls[0].arguments[0], 'sisu_leads?select=id')
})

test('o sexto lead do mesmo IP dá 429', async context => {
  context.mock.method(supabase, 'request', async () => ({ data: [{ id: 1 }], error: null }))
  const ip = freshIp()
  for (let i = 0; i < 5; i++) assert.equal((await postLead(post('/api/leads', LEAD, ip))).status, 200)
  assert.equal((await postLead(post('/api/leads', LEAD, ip))).status, 429)
})

test('duplicado (23505) vira sucesso e outros erros dão 500', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({
    data: null,
    error: '{"code":"23505","message":"duplicate key"}',
  }))
  const dup = await postLead(post('/api/leads', LEAD, freshIp()))
  assert.equal(dup.status, 200)
  assert.deepEqual(await dup.json(), LEAD_SUCCESS)

  request.mock.mockImplementation(async () => ({ data: null, error: 'boom' }))
  context.mock.method(console, 'error', () => {})
  const failed = await postLead(post('/api/leads', LEAD, freshIp()))
  assert.equal(failed.status, 500)
  assert.deepEqual(await failed.json(), { error: 'save_failed' })
})

test('honeypot responde 200 sem gravar; corpo grande dá 413; sem consentimento dá 400', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({ data: [{ id: 1 }], error: null }))
  const bot = await postLead(post('/api/leads', { ...LEAD, website: 'spam.com' }, freshIp()))
  assert.equal(bot.status, 200)
  assert.deepEqual(await bot.json(), LEAD_SUCCESS)

  const big = await postLead(post('/api/leads', JSON.stringify({ ...LEAD, nome: 'x'.repeat(5000) }), freshIp()))
  assert.equal(big.status, 413)

  const noConsent = await postLead(post('/api/leads', { ...LEAD, consent: false }, freshIp()))
  assert.equal(noConsent.status, 400)
  assert.equal(request.mock.callCount(), 0)
})
