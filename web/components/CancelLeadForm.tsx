'use client'

import { useId, useState, type FormEvent } from 'react'
import { isValidEmail, normalizeWhatsapp } from '@/lib/lead-validation'
import styles from './CancelLeadForm.module.css'

export default function CancelLeadForm() {
  const id = useId()
  const [contact, setContact] = useState('')
  const [website, setWebsite] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = contact.trim()
    if (!isValidEmail(value) && !normalizeWhatsapp(value)) {
      return setError('Informe o WhatsApp com DDD ou o e-mail cadastrado.')
    }
    setError(null)
    setSending(true)
    try {
      const response = await fetch('/api/leads/cancelar', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ contact: value, website }),
      })
      if (!response.ok) throw new Error('cancel_failed')
      const data = (await response.json()) as { message: string }
      setMessage(data.message)
    } catch {
      setError('Não foi possível cancelar agora. Tente novamente em instantes.')
    } finally {
      setSending(false)
    }
  }

  if (message) return <p role="status" className={styles.success}>{message}</p>

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.field}>
        <label htmlFor={`${id}-contact`}>WhatsApp (com DDD) ou e-mail</label>
        <input
          id={`${id}-contact`}
          type="text"
          autoComplete="off"
          value={contact}
          onChange={e => setContact(e.target.value)}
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
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button type="submit" className={styles.button} disabled={sending}>
        Cancelar avisos
      </button>
    </form>
  )
}
