import { ArrowRight, LoaderCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { MAX_QUESTION_LENGTH, questionLength, validQuestion } from '../../../supabase/functions/assistant/contract'
import { verifiedSessionId } from '../../../supabase/functions/assistant/validation'
import { warsawDate } from '../../lib/analytics'
import { containsProfanity, QUESTION_PROFANITY_MESSAGE } from '../../lib/profanity'
import { supabase } from '../../lib/supabase'
import { askAssistant, AssistantError, assistantRemaining } from '../../lib/assistant'
import { Button } from '../Button'
import { Modal } from '../Modal'

const QUESTION_LIMIT = 5
const storageKey = 'caterfoodex-assistant'

const examples = (year: number) => [
  `Który miesiąc ${year} roku miał najwyższy przychód?`,
  'Kto był największym klientem w tym roku?',
  'Jaki był food cost w maju i w grudniu?',
  'Ile zamówień czeka na potwierdzenie?',
]

interface Entry {
  question: string
  answer?: string
  error?: string
}

interface StoredState {
  entries: Entry[]
  remaining: number
}

/** Po wylogowaniu nowa sesja dostaje nowy limit, więc stara rozmowa znika. */
export function clearAssistantHistory() {
  try {
    sessionStorage.removeItem(storageKey)
  } catch {
    // Przeglądarka może blokować pamięć karty.
  }
}

function isEntry(value: unknown): value is Entry {
  return !!value && typeof value === 'object' &&
    'question' in value && typeof value.question === 'string' &&
    (!('answer' in value) || typeof value.answer === 'string') &&
    (!('error' in value) || typeof value.error === 'string')
}

function readStored(sessionId: string): StoredState {
  try {
    const raw = sessionStorage.getItem(storageKey)
    const parsed: unknown = raw && JSON.parse(raw)
    if (parsed && typeof parsed === 'object' &&
        'sessionId' in parsed && parsed.sessionId === sessionId &&
        'entries' in parsed && Array.isArray(parsed.entries) &&
        'remaining' in parsed && typeof parsed.remaining === 'number' && Number.isInteger(parsed.remaining)) {
      return {
        entries: parsed.entries.filter(isEntry).slice(-10).map((entry) =>
          entry.answer || entry.error ? entry : { ...entry, error: 'Przerwano pobieranie odpowiedzi.' },
        ),
        remaining: Math.max(0, Math.min(QUESTION_LIMIT, parsed.remaining)),
      }
    }
  } catch {
    // Uszkodzony zapis traktujemy jak nową rozmowę.
  }
  return { entries: [], remaining: QUESTION_LIMIT }
}

function questionsLeftLabel(count: number): string {
  if (count === 0) return 'Pytania w tej sesji zostały wykorzystane.'
  if (count === 1) return 'Zostało 1 pytanie w tej sesji.'
  return count >= 5
    ? `Zostało ${count} pytań w tej sesji.`
    : `Zostały ${count} pytania w tej sesji.`
}

interface ModalProps {
  open: boolean
  onClose: () => void
}

export function AssistantModal(props: ModalProps) {
  const [sessionId, setSessionId] = useState<string | null>(null)
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const id = session && verifiedSessionId(session.access_token)
      if (!id) clearAssistantHistory()
      setSessionId(id)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // Zmiana sesji odłącza też oczekującą odpowiedź i licznik poprzedniego logowania.
  return sessionId ? <Conversation key={sessionId} sessionId={sessionId} {...props} /> : null
}

function Conversation({ open, onClose, sessionId }: ModalProps & { sessionId: string }) {
  const [state, setState] = useState<StoredState>(() => readStored(sessionId))
  const [question, setQuestion] = useState('')
  const [pending, setPending] = useState(false)
  const areaRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ sessionId, ...state, entries: state.entries.slice(-10) }))
    } catch {
      // Rozmowa pozostaje w pamięci okna.
    }
  }, [sessionId, state])

  // Licznik pytań pilnuje serwer. Przy każdym otwarciu okna pobieramy jego stan,
  // bo zapis w przeglądarce bywa nieaktualny (druga karta, reset limitów).
  useEffect(() => {
    if (!open) return
    let current = true
    void assistantRemaining().then((remaining) => {
      if (current && remaining != null) setState((previous) => ({ ...previous, remaining }))
    })
    return () => {
      current = false
    }
  }, [open])

  // Po otwarciu okna i po każdej odpowiedzi ostatnie pytanie staje na górze,
  // żeby odpowiedź czytać od początku.
  useEffect(() => {
    const area = areaRef.current
    const last = listRef.current?.lastElementChild
    if (!open || !area || !last) return
    area.scrollTop += last.getBoundingClientRect().top - area.getBoundingClientRect().top - 20
  }, [open, state.entries.length, pending])

  const exhausted = state.remaining === 0
  const validLength = validQuestion(question)
  const blocked = validLength && containsProfanity(question.trim())
  const canAsk = !pending && !exhausted && validLength && !blocked

  async function ask(text: string) {
    const value = text.trim()
    if (pending || exhausted || !validQuestion(value) || containsProfanity(value)) return
    setPending(true)
    setQuestion('')
    setState((current) => ({ ...current, entries: [...current.entries.slice(-9), { question: value }] }))
    try {
      const result = await askAssistant(value)
      setState((current) => ({
        remaining: result.remaining,
        entries: current.entries.map((entry, index) =>
          index === current.entries.length - 1 ? { ...entry, answer: result.answer } : entry,
        ),
      }))
    } catch (error) {
      const failure =
        error instanceof AssistantError ? error : new AssistantError('UPSTREAM')
      setState((current) => ({
        remaining:
          failure.remaining ??
          (failure.code === 'LIMIT_SESSION' ? 0 : current.remaining),
        entries: current.entries.map((entry, index) =>
          index === current.entries.length - 1 ? { ...entry, error: failure.message } : entry,
        ),
      }))
    } finally {
      setPending(false)
      inputRef.current?.focus()
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void ask(question)
  }

  return (
    <Modal
      bodyClass="flex min-h-0 grow flex-col"
      onClose={onClose}
      open={open}
      panelClass="lg:h-[min(30rem,88dvh)]"
      title="Asystent AI"
      widthClass="lg:max-w-[42rem]"
    >
      <div className="min-h-0 grow overflow-y-auto px-6 py-5" ref={areaRef}>
        <p className="text-sm text-ink-muted">
          Odpowiada na pytania o zamówienia, klientów, menu i wyniki na podstawie danych demo.
          Odpowiedzi przygotowuje model Gemini, więc ważne liczby sprawdź w raporcie.
        </p>

        {state.entries.length === 0 ? (
          <div className="mt-5">
            <p className="text-sm font-medium text-ink" id="assistant-examples">
              Przykładowe pytania
            </p>
            <ul
              aria-labelledby="assistant-examples"
              className="mt-2 divide-y divide-line overflow-hidden rounded-md border border-line"
            >
              {examples(warsawDate().year).map((example) => (
                <li key={example}>
                  <button
                    className="group flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm text-ink transition-colors hover:bg-pine-tint hover:text-pine-deep focus-visible:bg-pine-tint focus-visible:outline-none active:bg-pine-line/40 disabled:pointer-events-none disabled:text-ink-faint"
                    disabled={exhausted || pending}
                    onClick={() => void ask(example)}
                    type="button"
                  >
                    {example}
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-pine transition-transform group-hover:translate-x-0.5 group-disabled:text-ink-faint motion-reduce:transition-none"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol aria-live="polite" className="mt-5 flex flex-col gap-4" ref={listRef}>
            {state.entries.map((entry, index) => (
              <li className="flex flex-col gap-2" key={`${index}-${entry.question}`}>
                <p className="self-end rounded-md bg-pine px-3.5 py-2 text-sm text-on-pine lg:max-w-[85%]">
                  {entry.question}
                </p>
                {entry.answer ? (
                  <p className="whitespace-pre-line rounded-md bg-sunken px-3.5 py-2.5 text-sm leading-relaxed text-ink lg:max-w-[92%]">
                    {entry.answer}
                  </p>
                ) : entry.error ? (
                  <p className="rounded-md bg-brick-tint px-3.5 py-2.5 text-sm text-brick-text lg:max-w-[92%]" role="alert">
                    {entry.error}
                  </p>
                ) : (
                  <p className="flex items-center gap-2 px-1 text-sm text-ink-muted" role="status">
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin text-pine" />
                    Asystent sprawdza dane
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>

      <form className="shrink-0 border-t border-line px-6 py-4" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="assistant-question">
          Pytanie do asystenta
        </label>
        <div className="flex items-end gap-2">
          <textarea
            className="field-sizing-content max-h-32 min-h-10 min-w-0 grow basis-0 resize-none rounded-sm border border-line bg-surface px-3 py-[calc(0.5rem-1px)] text-sm leading-6 text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-pine focus:ring-2 focus:ring-pine focus:ring-offset-2 focus:ring-offset-surface disabled:bg-sunken"
            disabled={exhausted}
            id="assistant-question"
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void ask(question)
              }
            }}
            placeholder={exhausted ? undefined : 'Wpisz pytanie'}
            ref={inputRef}
            rows={1}
            value={question}
          />
          <Button className="h-10 shrink-0" disabled={!canAsk} loading={pending} type="submit" variant="primary">
            Zapytaj
          </Button>
        </div>
        <p className="mt-2 flex justify-between gap-3 text-xs text-ink-muted">
          <span role={blocked ? 'alert' : undefined}>
            {blocked ? QUESTION_PROFANITY_MESSAGE : questionsLeftLabel(state.remaining)}
          </span>
          <span className="tabular-nums">
            {questionLength(question)}/{MAX_QUESTION_LENGTH}
          </span>
        </p>
      </form>
    </Modal>
  )
}
