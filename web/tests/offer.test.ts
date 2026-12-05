import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'

import { CONSENT_TEXT, LEAD_SUCCESS_MESSAGE } from '../lib/lead-validation'
import { gapAdvice, gapHeadline, type GapPlan } from '../lib/gap'
import * as offer from '../lib/offer'

const root = path.resolve(__dirname, '..')

test('preço da oferta não contém "R$"', () => {
  assert.equal(offer.OFFER_PRICE, '12x 59,90 · Plano Anual')
  for (const [name, value] of Object.entries(offer)) {
    if (name.startsWith('OFFER_')) assert.ok(!String(value).includes('R$'), name)
  }
})

test('nenhum arquivo de app, components ou lib contém "R$"', () => {
  const offenders: string[] = []
  for (const dir of ['app', 'components', 'lib']) {
    const base = path.join(root, dir)
    for (const entry of fs.readdirSync(base, { recursive: true }) as string[]) {
      if (!/\.tsx?$/.test(entry)) continue
      const file = path.join(base, entry)
      if (fs.readFileSync(file, 'utf8').includes('R$')) offenders.push(`${dir}/${entry}`)
    }
  }
  assert.deepEqual(offenders, [])
})

test('textos novos não usam travessão', () => {
  const plan: GapPlan = {
    missing: 1, deltaPer10: 1, bestArea: 'natureza', allEqual: false, lowestScoreArea: 'redacao',
  }
  const texts = [
    gapHeadline(plan, 'Medicina', 'UFGD'),
    gapAdvice(plan),
    gapAdvice({ ...plan, allEqual: true }),
    CONSENT_TEXT,
    LEAD_SUCCESS_MESSAGE,
  ]
  for (const text of texts) assert.doesNotMatch(text, /[—–]/)
})

test('offerUrl inclui utm_term só quando informado', () => {
  const withTerm = offer.offerUrl('resultado_falta', 12345)
  assert.match(withTerm, /utm_content=resultado_falta/)
  assert.match(withTerm, /utm_term=12345/)
  assert.doesNotMatch(offer.offerUrl('curso'), /utm_term/)
})
