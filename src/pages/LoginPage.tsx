import { useState } from 'react'
import type { FormEvent } from 'react'
import { LoaderCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { LogoFull } from '../components/Logo'

export function LoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage('')
    setLoading(true)

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (error) {
      setErrorMessage('Nie udało się zalogować. Sprawdź adres e-mail i hasło.')
      setLoading(false)
      return
    }

    navigate('/', { replace: true })
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg p-4">
      <section
        aria-labelledby="login-title"
        className="w-full max-w-md rounded-md border border-line bg-surface p-6 md:p-8"
        style={{
          boxShadow:
            '0 1px 2px oklch(0.25 0.015 50 / 0.06), 0 1px 3px oklch(0.25 0.015 50 / 0.04)',
        }}
      >
        <div className="mb-8 border-b border-line pb-6">
          <LogoFull className="text-ink" />
          <h1 className="mt-3 text-sm font-medium text-ink-muted" id="login-title">
            Zaloguj się do panelu
          </h1>
        </div>

        <form autoComplete="off" className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-ink-muted" htmlFor="email">
              Adres e-mail
            </label>
            <input
              autoComplete="off"
              className="h-9 rounded-sm border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors duration-150 placeholder:text-ink-faint focus:border-copper focus:ring-2 focus:ring-copper focus:ring-offset-2 focus:ring-offset-surface"
              id="email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-ink-muted" htmlFor="password">
              Hasło
            </label>
            <input
              autoComplete="new-password"
              className="h-9 rounded-sm border border-line bg-surface px-3 text-sm text-ink outline-none transition-colors duration-150 focus:border-copper focus:ring-2 focus:ring-copper focus:ring-offset-2 focus:ring-offset-surface"
              id="password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </div>

          {errorMessage ? (
            <p className="rounded-sm bg-brick-tint px-3 py-2 text-xs text-brick-text" role="alert">
              {errorMessage}
            </p>
          ) : null}

          <button
            className="flex h-9 items-center justify-center gap-2 rounded-sm bg-copper px-4 text-sm font-medium text-[oklch(0.98_0.005_85)] transition-colors duration-150 ease-out hover:bg-copper-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-50"
            disabled={loading}
            type="submit"
          >
            {loading ? (
              <>
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                <span>Logowanie</span>
              </>
            ) : (
              'Zaloguj'
            )}
          </button>
        </form>

        <div className="mt-6 rounded-sm bg-sunken px-4 py-3 text-xs text-ink-muted">
          <p className="font-medium uppercase tracking-[0.04em]">Konto demo</p>
          <dl className="mt-2 grid grid-cols-[3.5rem_1fr] gap-y-1">
            <dt>Login</dt>
            <dd className="font-medium text-ink">demo@caterfoodex.pl</dd>
            <dt>Hasło</dt>
            <dd className="font-medium text-ink">CaterDemo2026</dd>
          </dl>
          <p className="mt-2 text-ink-faint">
            Wspólne, publiczne demo: inne osoby widzą wpisy do nocnego resetu, więc nie podawaj
            prawdziwych danych
          </p>
          <button
            className="mt-2 font-medium text-copper transition-colors duration-150 hover:text-copper-deep focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-2 focus-visible:ring-offset-sunken"
            onClick={() => {
              setEmail('demo@caterfoodex.pl')
              setPassword('CaterDemo2026')
            }}
            type="button"
          >
            Wypełnij danymi demo
          </button>
        </div>
      </section>
    </main>
  )
}