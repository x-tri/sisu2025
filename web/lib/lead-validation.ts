import {
  parseCourseCode,
  parseGap,
  parseObject,
  parseUtms,
  type ParseResult,
  type UtmFields,
} from './event-validation'

export const CONSENT_VERSION = '2026-12-05'
export const CONSENT_TEXT =
  'Quero receber da XTRI, por WhatsApp/e-mail, avisos de prazos do SISU (inscrição, chamada, lista de espera) e ofertas da Plataforma XTRI. Posso cancelar quando quiser.'
export const MAX_LEAD_BODY_BYTES = 4096
export const LEAD_SUCCESS_MESSAGE = 'Pronto! Você vai receber os avisos do seu curso.'

export function normalizeWhatsapp(input: string): string | null {
  let digits = input.replace(/\D/g, '')
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2)
  }
  // Rejeita o zero de operadora: a regra é DDD + 9 + 8 dígitos, sem prefixos.
  return /^[1-9][1-9]9\d{8}$/.test(digits) ? `55${digits}` : null
}

export function isValidEmail(input: string): boolean {
  return input.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input)
}

export interface LeadRow extends UtmFields {
  nome: string | null
  whatsapp: string | null
  email: string | null
  course_code: number | null
  course_label: string | null
  gap: number | null
  consent_text: string
  consent_version: string
  consent_at: string
}

function optionalString(v: unknown): string | null | undefined {
  if (v === undefined || v === null) return null
  return typeof v === 'string' ? v.trim() : undefined
}

export function parseLeadBody(raw: string): ParseResult<LeadRow> {
  if (Buffer.byteLength(raw) > MAX_LEAD_BODY_BYTES) return { ok: false, error: 'too_large' }
  const body = parseObject(raw)
  if (!body) return { ok: false, error: 'invalid_json' }

  if (typeof body.website === 'string' && body.website !== '') {
    return { ok: false, error: 'honeypot' }
  }
  if (body.consent !== true) return { ok: false, error: 'consent_required' }

  const whatsappRaw = optionalString(body.whatsapp)
  const emailRaw = optionalString(body.email)
  const nome = optionalString(body.nome)
  const label = optionalString(body.course_label)
  if (whatsappRaw === undefined) return { ok: false, error: 'invalid_whatsapp' }
  if (emailRaw === undefined) return { ok: false, error: 'invalid_email' }
  if (nome === undefined || (nome !== null && (nome.length > 80 || /[\u0000-\u001f\u007f]/.test(nome)))) {
    return { ok: false, error: 'invalid_nome' }
  }
  if (label === undefined || (label !== null && label.length > 200)) {
    return { ok: false, error: 'invalid_course_label' }
  }

  let whatsapp: string | null = null
  if (whatsappRaw) {
    whatsapp = normalizeWhatsapp(whatsappRaw)
    if (!whatsapp) return { ok: false, error: 'invalid_whatsapp' }
  }
  let email: string | null = null
  if (emailRaw) {
    if (!isValidEmail(emailRaw)) return { ok: false, error: 'invalid_email' }
    email = emailRaw.toLowerCase()
  }
  if (!whatsapp && !email) return { ok: false, error: 'contact_required' }

  const courseCode = parseCourseCode(body.course_code)
  if (!courseCode.ok) return { ok: false, error: 'invalid_course_code' }
  const gap = parseGap(body.gap)
  if (!gap.ok) return { ok: false, error: 'invalid_gap' }
  const utms = parseUtms(body)
  if (!utms.ok) return { ok: false, error: 'invalid_utm' }

  return {
    ok: true,
    value: {
      nome: nome || null,
      whatsapp,
      email,
      course_code: courseCode.value,
      course_label: label || null,
      gap: gap.value,
      consent_text: CONSENT_TEXT,
      consent_version: CONSENT_VERSION,
      consent_at: new Date().toISOString(),
      ...utms.value,
    },
  }
}

export const CANCEL_SUCCESS_MESSAGE = 'Se o contato estava cadastrado, os avisos foram cancelados.'

export type CancelTarget = { column: 'whatsapp' | 'email'; value: string }

export function parseCancelBody(raw: string): ParseResult<CancelTarget> {
  if (Buffer.byteLength(raw) > MAX_LEAD_BODY_BYTES) return { ok: false, error: 'too_large' }
  const body = parseObject(raw)
  if (!body) return { ok: false, error: 'invalid_json' }
  if (typeof body.website === 'string' && body.website !== '') {
    return { ok: false, error: 'honeypot' }
  }

  const contact = typeof body.contact === 'string' ? body.contact.trim() : ''
  if (isValidEmail(contact)) return { ok: true, value: { column: 'email', value: contact.toLowerCase() } }
  const whatsapp = normalizeWhatsapp(contact)
  if (whatsapp) return { ok: true, value: { column: 'whatsapp', value: whatsapp } }
  return { ok: false, error: 'invalid_contact' }
}
