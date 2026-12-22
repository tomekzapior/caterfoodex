import { Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createClient, lookupNip, updateClient } from '../../lib/api'
import { normalizeNip } from '../../lib/calc'
import { containsProfanity, PROFANITY_MESSAGE } from '../../lib/profanity'
import type { ClientInput } from '../../lib/api'
import type { Client, OrderWithItems } from '../../lib/types'
import { Button } from '../Button'
import { Field, inputClass } from '../Field'
import { Modal } from '../Modal'
import { ClientHistory } from './ClientHistory'

type LookupFeedback = { kind: 'success' | 'error'; message: string } | null

const textareaClass = `${inputClass} min-h-16 resize-y py-2 sm:min-h-20`

function optionalValue(value: string): string | null {
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

export function ClientModal({
  client,
  orders,
  open,
  onClose,
  onSaved,
}: {
  client: Client | null
  orders: OrderWithItems[]
  open: boolean
  onClose: () => void
  onSaved: () => void | Promise<void>
}) {
  const [name, setName] = useState('')
  const [nip, setNip] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [lookupLoading, setLookupLoading] = useState(false)
  const [error, setError] = useState('')
  const [lookupFeedback, setLookupFeedback] = useState<LookupFeedback>(null)

  const lookup = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open) return

    setName(client?.name ?? '')
    setNip(client?.nip ?? '')
    setEmail(client?.email ?? '')
    setPhone(client?.phone ?? '')
    setAddress(client?.address ?? '')
    setNotes(client?.notes ?? '')
    setIsActive(client?.is_active ?? true)
    setSaving(false)
    setLookupLoading(false)
    setError('')
    setLookupFeedback(null)
    return () => lookup.current?.abort()
  }, [client, open])

  const handleLookup = async () => {
    if (nip.length !== 10) {
      setLookupFeedback({ kind: 'error', message: 'NIP musi mieć dokładnie 10 cyfr' })
      return
    }

    lookup.current?.abort()
    const request = new AbortController()
    lookup.current = request
    setLookupLoading(true)
    setLookupFeedback(null)

    try {
      const result = await lookupNip(nip, undefined, request.signal)
      if (request.signal.aborted) return
      setNip(result.nip)
      setName(result.name)
      if (result.address) setAddress(result.address)
      setLookupFeedback({
        kind: 'success',
        message: result.address
          ? 'Uzupełniono nazwę i adres firmy'
          : 'Uzupełniono nazwę firmy. Adres nie jest dostępny w rejestrze',
      })
    } catch (err) {
      if (request.signal.aborted) return
      setLookupFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Nie udało się pobrać danych firmy',
      })
    } finally {
      if (!request.signal.aborted) setLookupLoading(false)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving || lookupLoading) return

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Podaj nazwę klienta')
      return
    }
    if ([trimmedName, email, phone, address, notes].some(containsProfanity)) {
      setError(PROFANITY_MESSAGE)
      return
    }
    if (nip !== '' && nip.length !== 10) {
      setError('NIP musi mieć dokładnie 10 cyfr albo pozostać pusty')
      return
    }

    const input: ClientInput = {
      name: trimmedName,
      nip: optionalValue(nip),
      email: optionalValue(email),
      phone: optionalValue(phone),
      address: optionalValue(address),
      notes: optionalValue(notes),
      is_active: isActive,
    }

    setSaving(true)
    setError('')

    try {
      if (client) {
        await updateClient(client.id, input)
      } else {
        await createClient(input)
      }
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać klienta')
    } finally {
      setSaving(false)
    }
  }

  const nipDescription = lookupFeedback ? 'client-nip-help client-nip-feedback' : 'client-nip-help'

  return (
    <Modal
      footer={
        <>
          <Button disabled={saving} onClick={onClose}>
            Anuluj
          </Button>
          <Button disabled={lookupLoading} form="client-form" loading={saving} type="submit" variant="primary">
            {client ? 'Zapisz zmiany' : 'Dodaj klienta'}
          </Button>
        </>
      }
      onClose={onClose}
      error={error}
      open={open}
      saving={saving}
      title={client ? 'Karta klienta' : 'Nowy klient'}
      widthClass="lg:max-w-[35rem]"
    >
      <div className="flex flex-col gap-5 sm:gap-7">
        <form className="flex flex-col gap-3 sm:gap-5" id="client-form" onSubmit={handleSubmit}>
          <Field htmlFor="client-nip" label="NIP">
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  aria-describedby={nipDescription}
                  autoFocus={!client}
                  className={`${inputClass} max-lg:h-10 tabular-nums`}
                  id="client-nip"
                  inputMode="numeric"
                  onChange={(event) => {
                    lookup.current?.abort()
                    setLookupLoading(false)
                    setNip(normalizeNip(event.target.value).slice(0, 10))
                    setLookupFeedback(null)
                  }}
                  placeholder="10 cyfr"
                  value={nip}
                />
                <Button
                  className="shrink-0 max-lg:min-h-10 sm:min-w-36"
                  disabled={saving}
                  loading={lookupLoading}
                  onClick={() => void handleLookup()}
                >
                  {lookupLoading ? null : <Search aria-hidden="true" className="size-4" />}
                  Pobierz z MF
                </Button>
              </div>
              <p className="text-xs text-ink-muted max-sm:hidden" id="client-nip-help">
                Nazwa i adres uzupełnią się z Białej Listy MF.
              </p>
              {lookupFeedback ? (
                <p
                  className={`rounded-sm px-3 py-2 text-xs ${
                    lookupFeedback.kind === 'success'
                      ? 'bg-olive-tint text-olive-text'
                      : 'bg-brick-tint text-brick-text'
                  }`}
                  id="client-nip-feedback"
                  role={lookupFeedback.kind === 'error' ? 'alert' : 'status'}
                >
                  {lookupFeedback.message}
                </p>
              ) : null}
            </div>
          </Field>

          <Field htmlFor="client-name" label="Nazwa firmy">
            <input
              autoComplete="organization"
              autoFocus={Boolean(client)}
              className={`${inputClass} max-lg:h-10`}
              id="client-name"
              maxLength={200}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            <Field htmlFor="client-email" label="E-mail">
              <input
                autoComplete="email"
                className={`${inputClass} max-lg:h-10`}
                id="client-email"
                maxLength={160}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                value={email}
              />
            </Field>
            <Field htmlFor="client-phone" label="Telefon">
              <input
                autoComplete="tel"
                className={`${inputClass} max-lg:h-10 tabular-nums`}
                id="client-phone"
                maxLength={40}
                onChange={(event) => setPhone(event.target.value)}
                type="tel"
                value={phone}
              />
            </Field>
          </div>

          <Field htmlFor="client-address" label="Adres">
            <textarea
              autoComplete="street-address"
              className={textareaClass}
              id="client-address"
              maxLength={400}
              onChange={(event) => setAddress(event.target.value)}
              rows={2}
              value={address}
            />
          </Field>

          <Field htmlFor="client-notes" label="Notatki">
            <textarea
              className={`${textareaClass} sm:min-h-24`}
              id="client-notes"
              maxLength={2000}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              value={notes}
            />
          </Field>

          {client ? (
            <label className="flex min-h-10 items-center gap-3 text-sm text-ink">
              <input
                checked={isActive}
                className="size-4 shrink-0 accent-[var(--color-pine)]"
                onChange={(event) => setIsActive(event.target.checked)}
                type="checkbox"
              />
              <span>
                <span className="block font-medium">Klient aktywny</span>
                <span className="block text-xs text-ink-muted">
                  Nieaktywny klient nie pojawi się w nowych zamówieniach.
                </span>
              </span>
            </label>
          ) : null}

        </form>

        {client ? <ClientHistory orders={orders} /> : null}
      </div>
    </Modal>
  )
}
