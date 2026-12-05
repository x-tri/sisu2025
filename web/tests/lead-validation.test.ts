import assert from 'node:assert/strict'
import test from 'node:test'

import {
  CONSENT_TEXT,
  CONSENT_VERSION,
  isValidEmail,
  normalizeWhatsapp,
  parseLeadBody,
} from '../lib/lead-validation'

const parse = (body: unknown) => parseLeadBody(JSON.stringify(body))
const error = (body: unknown) => {
  const result = parse(body)
  return result.ok ? null : result.error
}

test('normalizeWhatsapp aceita formatos comuns', () => {
  for (const input of ['(67) 99999-1234', '67999991234', '+55 67 99999-1234', '5567999991234']) {
    assert.equal(normalizeWhatsapp(input), '5567999991234', input)
  }
})

test('normalizeWhatsapp rejeita inválidos', () => {
  for (const input of ['67 3421-1234', '0000', 'abc', '', '01999991234', '067999991234', '6799999123']) {
    assert.equal(normalizeWhatsapp(input), null, input)
  }
})

test('isValidEmail', () => {
  assert.equal(isValidEmail('a@b.co'), true)
  assert.equal(isValidEmail('a@b'), false)
  assert.equal(isValidEmail('a b@c.com'), false)
  assert.equal(isValidEmail(`${'a'.repeat(250)}@b.com`), false)
})

test('aceita só WhatsApp ou só e-mail', () => {
  const onlyWhats = parse({ whatsapp: '(67) 99999-1234', consent: true })
  assert.ok(onlyWhats.ok)
  assert.equal(onlyWhats.value.email, null)
  const onlyEmail = parse({ email: 'Ana@Exemplo.com', consent: true })
  assert.ok(onlyEmail.ok)
  assert.equal(onlyEmail.value.email, 'ana@exemplo.com')
  assert.equal(onlyEmail.value.whatsapp, null)
})

test('rejeita sem contato, sem consentimento e honeypot', () => {
  assert.equal(error({ consent: true }), 'contact_required')
  assert.equal(error({ whatsapp: '(67) 99999-1234' }), 'consent_required')
  assert.equal(error({ whatsapp: '(67) 99999-1234', consent: false }), 'consent_required')
  assert.equal(error({ whatsapp: '(67) 99999-1234', consent: true, website: 'x.com' }), 'honeypot')
})

test('WhatsApp ou e-mail preenchido e inválido rejeita mesmo com o outro válido', () => {
  assert.equal(error({ whatsapp: '123', email: 'a@b.co', consent: true }), 'invalid_whatsapp')
  assert.equal(error({ whatsapp: '(67) 99999-1234', email: 'x', consent: true }), 'invalid_email')
})

test('consentimento é definido pelo servidor', () => {
  const result = parse({
    whatsapp: '67999991234', consent: true, nome: '  Ana ', course_code: 12345, gap: -3,
    consent_text: 'falso', consent_version: '1999', consent_at: '1999-01-01T00:00:00Z',
  })
  assert.ok(result.ok)
  assert.equal(result.value.consent_text, CONSENT_TEXT)
  assert.equal(result.value.consent_version, CONSENT_VERSION)
  assert.notEqual(result.value.consent_at, '1999-01-01T00:00:00Z')
  assert.equal(result.value.nome, 'Ana')
})

test('nome com controle ou longo demais é rejeitado', () => {
  assert.equal(error({ whatsapp: '67999991234', consent: true, nome: 'a\u0000b' }), 'invalid_nome')
  assert.equal(error({ whatsapp: '67999991234', consent: true, nome: 'a'.repeat(81) }), 'invalid_nome')
})
