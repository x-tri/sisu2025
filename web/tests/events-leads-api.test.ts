import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { NextRequest } from 'next/server'

import { POST as postEvent } from '../app/api/events/route'
import { POST as postLead } from '../app/api/leads/route'
import { POST as postCancel } from '../app/api/leads/cancelar/route'
import { clientIp } from '../lib/rate-limit'
import { supabase } from '../lib/supabase'

const SID = '3f2b8c1e-5a4d-4e6f-9b0a-1c2d3e4f5a6b'
const EVENT = { session_id: SID, event: 'page_view', path: '/' }
const LEAD_SUCCESS = { message: 'Pronto! Você vai receber os avisos do seu curso.' }

let nextIp = 0
const freshIp = () => `10.0.0.${++nextIp}`

function post(url: string, body: unknown, ip: string): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'x-real-ip': ip, 'content-type': 'text/plain' },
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

test('valor falsificado no início do X-Forwarded-For não muda a chave do limite', async context => {
  context.mock.method(supabase, 'request', async () => ({ data: [{ id: 1 }], error: null }))
  const ip = freshIp()
  const forged = (i: number) => new NextRequest('http://localhost/api/events', {
    method: 'POST',
    headers: { 'x-forwarded-for': `1.2.3.${i}, ${ip}` },
    body: JSON.stringify(EVENT),
  })
  for (let i = 0; i < 60; i++) assert.equal((await postEvent(forged(i))).status, 204)
  assert.equal((await postEvent(forged(99))).status, 429)
})

test('ordem do IP: último XFF, x-real-ip como alternativa, desconhecido', () => {
  const ip = (h: Record<string, string>) => clientIp(new Headers(h))
  assert.equal(ip({ 'cf-connecting-ip': 'a', 'x-real-ip': 'b', 'x-forwarded-for': 'c, d' }), 'd')
  assert.equal(ip({ 'x-real-ip': 'forjado', 'x-forwarded-for': 'x, y, d' }), ip({ 'x-forwarded-for': 'd' }))
  assert.equal(ip({ 'x-real-ip': 'b' }), 'b')
  assert.equal(ip({ 'cf-connecting-ip': 'a' }), 'desconhecido')
  assert.equal(ip({}), 'desconhecido')
})

test('corpo acima do limite pelo stream dá 413 sem Content-Length', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({ data: [{ id: 1 }], error: null }))
  const streamed = (url: string, size: number) => {
    const chunk = new TextEncoder().encode('x'.repeat(1024))
    let sent = 0
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= size) return controller.close()
        sent += chunk.length
        controller.enqueue(chunk)
      },
    })
    return new NextRequest(`http://localhost${url}`, {
      method: 'POST',
      headers: { 'x-real-ip': freshIp() },
      body,
      duplex: 'half',
    } as ConstructorParameters<typeof NextRequest>[1])
  }
  assert.equal((await postEvent(streamed('/api/events', 3 * 1024))).status, 413)
  assert.equal((await postLead(streamed('/api/leads', 5 * 1024))).status, 413)
  assert.equal(request.mock.callCount(), 0)
})

const CANCEL_SUCCESS = { message: 'Se o contato estava cadastrado, os avisos foram cancelados.' }

test('POST /api/leads/cancelar revoga as linhas ativas do WhatsApp', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({ data: null, error: null }))
  const response = await postCancel(post('/api/leads/cancelar', { contact: '(67) 99999-1234' }, freshIp()))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), CANCEL_SUCCESS)
  const [endpoint, options] = request.mock.calls[0].arguments as unknown as [string, RequestInit]
  assert.equal(endpoint, 'sisu_leads?whatsapp=eq.5567999991234&revoked_at=is.null&select=id')
  assert.equal(options.method, 'PATCH')
  const sent = JSON.parse(String(options.body))
  assert.ok(!Number.isNaN(Date.parse(sent.revoked_at)))
  assert.equal(sent.nome, null)
  assert.equal(sent.course_label, null)
  assert.equal(sent.gap, null)
})

test('cancelar por e-mail normaliza e codifica o valor', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({ data: null, error: null }))
  await postCancel(post('/api/leads/cancelar', { contact: ' Ana+x@Exemplo.com ' }, freshIp()))
  assert.equal(
    request.mock.calls[0].arguments[0],
    'sisu_leads?email=eq.ana%2Bx%40exemplo.com&revoked_at=is.null&select=id',
  )
})

test('cancelar: inválido 400, honeypot genérico sem gravar, grande 413, falha 500', async context => {
  const request = context.mock.method(supabase, 'request', async () => ({ data: null, error: null }))
  context.mock.method(console, 'error', () => {})

  assert.equal((await postCancel(post('/api/leads/cancelar', { contact: 'abc' }, freshIp()))).status, 400)
  const bot = await postCancel(post('/api/leads/cancelar', { contact: 'a@b.co', website: 'x' }, freshIp()))
  assert.equal(bot.status, 200)
  assert.deepEqual(await bot.json(), CANCEL_SUCCESS)
  const big = await postCancel(post('/api/leads/cancelar', JSON.stringify({ contact: 'x'.repeat(5000) }), freshIp()))
  assert.equal(big.status, 413)
  assert.equal(request.mock.callCount(), 0)

  request.mock.mockImplementation(async () => ({ data: null, error: 'boom' }))
  assert.equal((await postCancel(post('/api/leads/cancelar', { contact: 'a@b.co' }, freshIp()))).status, 500)
})

test('cancelar: o 6º pedido do mesmo IP dá 429', async context => {
  context.mock.method(supabase, 'request', async () => ({ data: null, error: null }))
  const ip = freshIp()
  for (let i = 0; i < 5; i++) {
    assert.equal((await postCancel(post('/api/leads/cancelar', { contact: 'a@b.co' }, ip))).status, 200)
  }
  assert.equal((await postCancel(post('/api/leads/cancelar', { contact: 'a@b.co' }, ip))).status, 429)
})

test('migração: índices únicos de contato valem só para linhas ativas', () => {
  const sql = readFileSync('../supabase/migrations/20261205000100_create_sisu_leads.sql', 'utf8')
  const indexes = sql.match(/create unique index[^;]+;/g) ?? []
  assert.equal(indexes.length, 2)
  for (const index of indexes) assert.match(index, /revoked_at is null/)
})

for (const [label, status, payload] of [['204 vazia', 204, null], ['200 com []', 200, '[]']] as const) {
  test(`cancelar responde sucesso com resposta ${label} do Supabase`, async context => {
    const urls: string[] = []
    const prefer: Array<string | undefined> = []
    context.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      urls.push(url)
      prefer.push((init.headers as Record<string, string>).Prefer)
      return new Response(payload, { status })
    })

    const response = await postCancel(post('/api/leads/cancelar', { contact: 'a@b.co' }, freshIp()))

    assert.equal(response.status, 200)
    assert.equal(urls.length, 1)
    assert.deepEqual(prefer, ['return=representation'])
  })
}
