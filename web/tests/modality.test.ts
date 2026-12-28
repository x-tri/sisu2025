import assert from 'node:assert/strict'
import test from 'node:test'

import {
  canonicalModalityId,
  compareModalities,
  formatModalityOptionLabel,
  getModalityCode,
  getModalityFamily,
  getModalityShortName,
  matchModality,
  sortModalitiesCanonically,
} from '../utils/modality'

const PUBLIC_SCHOOL_LOW_INCOME =
  'Candidatos com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PPI_LOW_INCOME =
  'Candidatos autodeclarados pretos, pardos ou indígenas, com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PPI =
  'Candidatos autodeclarados pretos, pardos ou indígenas que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL =
  'Candidatos que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PCD_LOW_INCOME =
  'Candidatos com deficiência, com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PCD =
  'Candidatos com deficiência que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PPI_PCD_LOW_INCOME =
  'Candidatos autodeclarados pretos, pardos ou indígenas com deficiência, com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PPI_PCD =
  'Candidatos autodeclarados pretos, pardos ou indígenas com deficiência que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PP_LOW_INCOME =
  'Candidatos autodeclarados pretos ou pardos, com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_PP =
  'Candidatos autodeclarados pretos ou pardos que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_INDIGENOUS_LOW_INCOME =
  'Candidatos autodeclarados indígenas, com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
const PUBLIC_SCHOOL_INDIGENOUS =
  'Candidatos autodeclarados indígenas que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.'
const QUILOMBOLA_LOW_INCOME =
  'Candidatos autodeclarados quilombolas, com renda familiar bruta per capita igual ou inferior a 1 salário mínimo e que tenham cursado integralmente o ensino médio em escolas públicas.'
const QUILOMBOLA =
  'Candidatos autodeclarados quilombolas que, independentemente da renda, tenham cursado integralmente o ensino médio em escolas públicas.'
const BROAD_PCD = 'Candidatos com deficiência (Ampla concorrência)'

function ids(codes: number[]) {
  return codes.map(code => ({ id: String(code), name: '' }))
}

test('ordena 2026 na ordem canônica', () => {
  const ordered = sortModalitiesCanonically(
    ids([684, 689, 687, 41, 685, 683, 686, 682, 699]),
  )
  assert.deepEqual(
    ordered.map(option => option.id),
    ['41', '686', '682', '687', '683', '685', '684', '689', '699'],
  )
})

test('ordena 2024 na ordem canônica', () => {
  const ordered = sortModalitiesCanonically(
    ids([610, 615, 613, 41, 611, 609, 612, 608, 622]),
  )
  assert.deepEqual(
    ordered.map(option => option.id),
    ['41', '612', '608', '613', '609', '611', '610', '615', '622'],
  )
})

test('ordena 2023 na ordem canônica', () => {
  const ordered = sortModalitiesCanonically(
    ids([233, 243, 234, 242, 220, 289, 221, 249, 41]),
  )
  assert.deepEqual(
    ordered.map(option => option.id),
    ['41', '249', '221', '289', '220', '242', '234', '243', '233'],
  )
})

test('ordena cotas específicas pelo rótulo curto no grupo final', () => {
  const ordered = sortModalitiesCanonically(ids([816, 690, 691, 689, 41, 686, 699]))
  assert.deepEqual(
    ordered.map(option => option.id),
    ['41', '686', '689', '699', '691', '816', '690'],
  )
})

test('mapeia todos os códigos históricos para família e rótulo', () => {
  const table: Array<[number, string, string]> = [
    [41, 'broad-competition', 'Ampla concorrência'],
    [686, 'public-school-low-income', 'L1 · EP + renda'],
    [612, 'public-school-low-income', 'L1 · EP + renda'],
    [249, 'public-school-low-income', 'L1 · EP + renda'],
    [682, 'public-school-low-income-ppi', 'L2 · EP + renda + PPI'],
    [608, 'public-school-low-income-ppi', 'L2 · EP + renda + PPI'],
    [221, 'public-school-low-income-ppi', 'L2 · EP + renda + PPI'],
    [687, 'public-school', 'L5 · EP'],
    [613, 'public-school', 'L5 · EP'],
    [289, 'public-school', 'L5 · EP'],
    [683, 'public-school-ppi', 'L6 · EP + PPI'],
    [609, 'public-school-ppi', 'L6 · EP + PPI'],
    [220, 'public-school-ppi', 'L6 · EP + PPI'],
    [685, 'public-school-low-income-pcd', 'L9 · EP + renda + PcD'],
    [611, 'public-school-low-income-pcd', 'L9 · EP + renda + PcD'],
    [242, 'public-school-low-income-pcd', 'L9 · EP + renda + PcD'],
    [234, 'public-school-low-income-ppi-pcd', 'L10 · EP + renda + PPI + PcD'],
    [684, 'public-school-pcd', 'L13 · EP + PcD'],
    [610, 'public-school-pcd', 'L13 · EP + PcD'],
    [243, 'public-school-pcd', 'L13 · EP + PcD'],
    [233, 'public-school-ppi-pcd', 'L14 · EP + PPI + PcD'],
    [689, 'public-school-low-income-quilombola', 'Quilombola · EP + renda'],
    [615, 'public-school-low-income-quilombola', 'Quilombola · EP + renda'],
    [699, 'public-school-quilombola', 'Quilombola · EP'],
    [622, 'public-school-quilombola', 'Quilombola · EP'],
    [690, 'public-school-low-income-pp', 'PP · EP + renda'],
    [616, 'public-school-low-income-pp', 'PP · EP + renda'],
    [219, 'public-school-low-income-pp', 'PP · EP + renda'],
    [691, 'public-school-low-income-indigenous', 'Indígena · EP + renda'],
    [617, 'public-school-low-income-indigenous', 'Indígena · EP + renda'],
    [213, 'public-school-low-income-indigenous', 'Indígena · EP + renda'],
    [692, 'public-school-pp', 'PP · EP'],
    [618, 'public-school-pp', 'PP · EP'],
    [218, 'public-school-pp', 'PP · EP'],
    [693, 'public-school-indigenous', 'Indígena · EP'],
    [619, 'public-school-indigenous', 'Indígena · EP'],
    [212, 'public-school-indigenous', 'Indígena · EP'],
    [816, 'broad-pcd', 'PcD · ampla'],
  ]

  for (const [code, family, shortName] of table) {
    assert.equal(getModalityFamily('', code), family, `family for ${code}`)
    assert.equal(getModalityShortName(code, ''), shortName, `shortName for ${code}`)
  }
})

test('códigos historicamente distintos permanecem em famílias distintas', () => {
  assert.notEqual(getModalityFamily('', 689), getModalityFamily('', 699))
  assert.notEqual(getModalityFamily('', 689), getModalityFamily('', 686))
  assert.notEqual(getModalityFamily('', 690), getModalityFamily('', 682))
  assert.notEqual(getModalityFamily('', 691), getModalityFamily('', 682))
  assert.notEqual(getModalityFamily('', 692), getModalityFamily('', 683))
  assert.notEqual(getModalityFamily('', 816), getModalityFamily('', 41))
  assert.notEqual(getModalityFamily('', 234), getModalityFamily('', 685))
  assert.notEqual(getModalityFamily('', 233), getModalityFamily('', 684))
})

test('quilombola com renda nunca é L1', () => {
  const name =
    'Candidatos quilombolas com renda familiar bruta per capita ' +
    'igual ou inferior a 1 salário mínimo e que tenham cursado ' +
    'integralmente o ensino médio em escolas públicas.'

  assert.equal(getModalityCode(name), 'quilombola')
  assert.equal(getModalityShortName(689, name), 'Quilombola · EP + renda')
  assert.equal(getModalityFamily(name), 'public-school-low-income-quilombola')
  assert.equal(getModalityFamily(QUILOMBOLA), 'public-school-quilombola')
})

test('PcD ampla não corresponde a Ampla', () => {
  const options = [{
    modality_code: 816,
    modality_name: 'Candidatos com deficiência (Ampla concorrência)',
  }]

  assert.equal(matchModality('41', options), null)
  assert.equal(matchModality('ampla', options), null)
  assert.equal(getModalityFamily(BROAD_PCD), 'broad-pcd')
  assert.notEqual(getModalityFamily(BROAD_PCD), 'broad-competition')
})

test('formata sem duplicar ampla', () => {
  assert.equal(
    formatModalityOptionLabel({ id: '41', name: 'Ampla concorrência' }),
    'Ampla concorrência',
  )
})

test('formata opção com sigla preservando o nome oficial', () => {
  assert.equal(
    formatModalityOptionLabel({ id: '686', name: PUBLIC_SCHOOL_LOW_INCOME }),
    `L1 · EP + renda · ${PUBLIC_SCHOOL_LOW_INCOME}`,
  )
  assert.equal(
    formatModalityOptionLabel({ id: '41', name: 'Ampla Concorrência' }),
    'Ampla concorrência',
  )
})

test('ordenação não muta a coleção original', () => {
  const input = ids([699, 41, 686])
  const snapshot = input.map(option => option.id)
  const ordered = sortModalitiesCanonically(input)

  assert.deepEqual(input.map(option => option.id), snapshot)
  assert.deepEqual(ordered.map(option => option.id), ['41', '686', '699'])
})

test('desempata modalidades desconhecidas por rótulo, nome oficial e código', () => {
  const ordered = sortModalitiesCanonically([
    { id: '901', name: 'Ação afirmativa própria da instituição' },
    { id: '900', name: 'Ação afirmativa própria da instituição' },
  ])
  assert.deepEqual(ordered.map(option => option.id), ['900', '901'])

  const byName = sortModalitiesCanonically([
    { id: '900', name: 'Zebra' },
    { id: '901', name: 'Alfa' },
  ])
  assert.deepEqual(byName.map(option => option.id), ['901', '900'])
  assert.equal(
    compareModalities(
      { id: '900', name: 'Ação afirmativa própria da instituição' },
      { id: '901', name: 'Ação afirmativa própria da instituição' },
    ) < 0,
    true,
  )
})

test('reconhece L10 sem confundir com L1 e aceita texto sem acento', () => {
  assert.equal(getModalityCode('Candidatos com renda (L10)'), 'L10')
  assert.equal(getModalityCode('Candidatos com renda (L1)'), 'L1')
  assert.equal(getModalityCode('Candidatos com deficiência (L13)'), 'L13')
  assert.equal(
    getModalityCode(
      'Candidatos com renda familiar bruta per capita igual ou inferior a 1 salario minimo e que tenham cursado integralmente o ensino medio em escolas publicas.',
    ),
    'L1',
  )
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PPI_LOW_INCOME), 'L2')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PPI), 'L6')
  assert.equal(getModalityCode(PUBLIC_SCHOOL), 'L5')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PCD_LOW_INCOME), 'L9')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PCD), 'L13')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PPI_PCD_LOW_INCOME), 'L10')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PPI_PCD), 'L14')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PP_LOW_INCOME), 'pp')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_PP), 'pp')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_INDIGENOUS_LOW_INCOME), 'indigenas')
  assert.equal(getModalityCode(PUBLIC_SCHOOL_INDIGENOUS), 'indigenas')
  assert.equal(getModalityCode(QUILOMBOLA_LOW_INCOME), 'quilombola')
  assert.equal(getModalityCode(QUILOMBOLA), 'quilombola')
})

test('famílias textuais reconhecem variantes PP, indígena e PcD', () => {
  assert.equal(getModalityFamily(PUBLIC_SCHOOL_PP_LOW_INCOME), 'public-school-low-income-pp')
  assert.equal(getModalityFamily(PUBLIC_SCHOOL_PP), 'public-school-pp')
  assert.equal(
    getModalityFamily(PUBLIC_SCHOOL_INDIGENOUS_LOW_INCOME),
    'public-school-low-income-indigenous',
  )
  assert.equal(getModalityFamily(PUBLIC_SCHOOL_INDIGENOUS), 'public-school-indigenous')
  assert.equal(getModalityFamily(PUBLIC_SCHOOL_PCD_LOW_INCOME), 'public-school-low-income-pcd')
  assert.equal(getModalityFamily(PUBLIC_SCHOOL_PCD), 'public-school-pcd')
  assert.equal(
    getModalityFamily(PUBLIC_SCHOOL_PPI_PCD_LOW_INCOME),
    'public-school-low-income-ppi-pcd',
  )
  assert.equal(getModalityFamily(PUBLIC_SCHOOL_PPI_PCD), 'public-school-ppi-pcd')
  assert.equal(getModalityFamily(PUBLIC_SCHOOL_LOW_INCOME), 'public-school-low-income')
  assert.equal(getModalityFamily(PUBLIC_SCHOOL), 'public-school')
})

test('cotas específicas com renda não viram L1', () => {
  assert.equal(
    getModalityCode('Candidatos transgêneros com renda familiar de até 1 salário mínimo'),
    'trans',
  )
  assert.equal(getModalityCode('Candidatos ciganos com renda familiar'), 'ciganos')
  assert.equal(getModalityCode('Candidatos da educação do campo com renda'), 'rural')
  assert.equal(getModalityCode('Candidatos refugiados com renda familiar'), 'other')
  assert.equal(
    getModalityFamily('Candidatos trans com renda familiar e ensino médio em escolas públicas'),
    'unknown',
  )
})

test('descrição desconhecida permanece unknown e preserva nome oficial', () => {
  const name = 'Ação afirmativa própria da instituição'
  assert.equal(getModalityCode(name), 'other')
  assert.equal(getModalityFamily(name), 'unknown')
  assert.equal(getModalityShortName(900, name), name)
})

test('fallback preserva siglas desconhecidas e nome oficial específico', () => {
  assert.equal(getModalityShortName(5, 'Candidatos com renda familiar (L3)'), 'L3')
  assert.equal(getModalityShortName(900, ''), 'Modalidade 900')
  assert.equal(getModalityShortName(null, ''), 'Modalidade não informada')
  assert.equal(
    getModalityShortName(null, 'Candidatos com deficiência (Ampla concorrência)'),
    'PcD · ampla',
  )
})

test('matchModality respeita código exato, aliases e wildcard legado', () => {
  const modalities = [
    { modality_code: 612, modality_name: PUBLIC_SCHOOL_LOW_INCOME },
    { modality_code: 816, modality_name: BROAD_PCD },
    { modality_code: 41, modality_name: 'Ampla concorrência' },
  ]

  assert.equal(matchModality('612', modalities)?.modality_code, 612)
  assert.equal(matchModality('686', modalities), null)
  assert.equal(matchModality('L1', modalities)?.modality_code, 612)
  assert.equal(matchModality('ampla', modalities)?.modality_code, 41)
  assert.equal(matchModality('deficiencia', [modalities[1]])?.modality_code, 816)
  assert.equal(canonicalModalityId(686, 'Outra descrição'), '686')
  assert.equal(canonicalModalityId(null, PUBLIC_SCHOOL_LOW_INCOME), 'L1')
})

test('fronteira de trans evita falsos positivos e mantém cotas trans', () => {
  const teaPcd = 'Candidatos com deficiência ou Transtorno do Espectro Autista'
  const teaPublicSchool = 'Candidatos com deficiência ou Transtorno do Espectro Autista que tenham cursado integralmente o ensino médio em escolas públicas.'
  const transfer = 'Candidatos por transferência externa'
  const transition = 'Programa de transição acadêmica'

  assert.equal(getModalityCode(teaPcd), 'deficiencia')
  assert.equal(getModalityShortName(950, teaPcd), 'PcD')
  assert.equal(getModalityCode(teaPublicSchool), 'L13')
  assert.equal(getModalityFamily(teaPublicSchool), 'public-school-pcd')
  assert.equal(getModalityShortName(951, teaPublicSchool), 'L13 · EP + PcD')
  assert.equal(getModalityCode(transfer), 'other')
  assert.equal(getModalityShortName(952, transfer), transfer)
  assert.equal(getModalityCode(transition), 'other')
  assert.equal(getModalityShortName(953, transition), transition)

  for (const label of [
    'Vagas reservadas para pessoas trans',
    'Candidatos transexuais',
    'Candidatos transgênero',
    'Candidatos travestis',
  ]) {
    assert.equal(getModalityCode(label), 'trans')
    assert.equal(getModalityShortName(960, label), 'Trans')
  }
  assert.equal(
    getModalityFamily('Candidatos travestis com renda familiar e ensino médio em escolas públicas'),
    'unknown',
  )
})

test('canonicalRank ordena modalidades com código desconhecido pela família inferida', () => {
  const ordered = sortModalitiesCanonically([
    { id: '993', name: 'Ação afirmativa própria da instituição' },
    { id: '992', name: PUBLIC_SCHOOL },
    { id: '990', name: PUBLIC_SCHOOL_LOW_INCOME },
    { id: '991', name: 'Ampla concorrência' },
  ])

  assert.deepEqual(ordered.map(option => option.id), ['991', '990', '992', '993'])
})
