'use client'

import { useId, useState, type FormEvent } from 'react'
import { CONSENT_TEXT, LEAD_SUCCESS_MESSAGE, isValidEmail, normalizeWhatsapp } from '@/lib/lead-validation'
import { getUtm, track } from '@/lib/track'
import styles from './LeadCapture.module.css'

interface LeadCaptureProps {
  courseCode: number
  courseLabel: string
  gap: number
}

export default function LeadCapture({ courseCode, courseLabel, gap }: LeadCaptureProps) {
  const id = useId()
  const [nome, setNome] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!consent) return setError('Marque a caixa para receber os avisos.')
    const hasWhatsapp = whatsapp.trim() !== ''
    if (hasWhatsapp && !normalizeWhatsapp(whatsapp)) {
      return setError('Informe um WhatsApp com DDD, por exemplo (67) 99999-1234.')
    }
    const hasEmail = email.trim() !== ''
    if (hasEmail && !isValidEmail(email.trim())) return setError('Informe um e-mail válido.')
    if (!hasWhatsapp && !hasEmail) {
      return setError('Informe um WhatsApp com DDD, por exemplo (67) 99999-1234.')
    }

    setError(null)
    setSending(true)
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          nome,
          whatsapp,
          email,
          consent: true,
          website,
          course_code: courseCode,
          course_label: courseLabel,
          gap,
          ...getUtm(),
        }),
      })
      if (!response.ok) throw new Error('save_failed')
      track('lead_submit', { course_code: courseCode, gap })
      setDone(true)
    } catch {
      setError('Não foi possível salvar agora. Tente novamente em instantes.')
    } finally {
      setSending(false)
    }
  }

  const titleId = `${id}-title`

  if (done) {
    return (
      <section className={styles.lead} aria-labelledby={titleId}>
        <h3 id={titleId} className={styles.title}>Avisos do seu curso</h3>
        <p role="status" className={styles.success}>{LEAD_SUCCESS_MESSAGE}</p>
      </section>
    )
  }

  return (
    <section className={styles.lead} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.title}>Avisos do seu curso</h3>
      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.field}>
          <label htmlFor={`${id}-whatsapp`}>WhatsApp (com DDD)</label>
          <input
            id={`${id}-whatsapp`}
            type="tel"
            autoComplete="tel-national"
            inputMode="tel"
            value={whatsapp}
            onChange={e => setWhatsapp(e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-email`}>E-mail</label>
          <input
            id={`${id}-email`}
            type="email"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor={`${id}-nome`}>Nome (opcional)</label>
          <input
            id={`${id}-nome`}
            type="text"
            autoComplete="given-name"
            maxLength={80}
            value={nome}
            onChange={e => setNome(e.target.value)}
          />
        </div>
        <input
          className={styles.trap}
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={website}
          onChange={e => setWebsite(e.target.value)}
        />
        <label className={styles.consent}>
          <input
            type="checkbox"
            checked={consent}
            onChange={e => setConsent(e.target.checked)}
          />
          <span>{CONSENT_TEXT}</span>
        </label>
        <p className={styles.privacy}>
          Veja a <a href="/politica-de-privacidade">política de privacidade</a>.
          Para parar de receber, <a href="/cancelar-avisos">cancele os avisos</a>.
        </p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button type="submit" className={styles.button} disabled={!consent || sending}>
          Receber avisos
        </button>
      </form>
    </section>
  )
}
