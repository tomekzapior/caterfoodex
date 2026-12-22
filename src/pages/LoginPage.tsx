import { useState } from 'react'
import type { FormEvent } from 'react'
import { Code2, LoaderCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { buttonClass } from '../components/Button'
import { inputClass } from '../components/Field'
import { REPO_URL } from '../lib/links'
import { LogoMark } from '../components/Logo'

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

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setErrorMessage(
          error.status === 429
            ? 'Za dużo prób logowania. Odczekaj chwilę i spróbuj ponownie.'
            : error.status === 400
              ? 'Nie udało się zalogować. Sprawdź adres e-mail i hasło.'
              : 'Nie udało się połączyć z serwerem. Spróbuj ponownie za chwilę.',
        )
        setLoading(false)
        return
      }
    } catch {
      setErrorMessage('Nie udało się połączyć z serwerem. Spróbuj ponownie za chwilę.')
      setLoading(false)
      return
    }

    navigate('/', { replace: true })
  }

  return (
    <main className="flex min-h-screen flex-col items-center bg-rail px-4 py-6 text-rail-ink">
      <div className="flex w-full grow flex-col items-center justify-center py-6">
        <div className="flex items-center gap-4 [--color-copper:var(--color-copper-bright)]">
          <LogoMark className="size-11 shrink-0" />
          <span className="font-display text-4xl leading-none">CaterFoodex</span>
        </div>

        <section
          aria-labelledby="login-title"
          className="mt-8 w-full max-w-[26rem] rounded-lg bg-surface p-6 text-ink shadow-[0_24px_64px_oklch(0.16_0.03_165/0.45)] lg:p-8"
        >
          <h1 className="font-display text-xl leading-tight text-ink" id="login-title">
            Zaloguj się do panelu
          </h1>

          <form autoComplete="off" className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit}>
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium text-ink-muted" htmlFor="email">
                Adres e-mail
              </label>
              <input
                autoComplete="off"
                className={`${inputClass} max-lg:h-10`}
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
                autoComplete="current-password"
                className={`${inputClass} max-lg:h-10`}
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
              className={buttonClass('primary', 'mt-1 max-lg:h-10')}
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

          <div className="mt-6 rounded-md bg-sunken px-4 py-3.5 text-sm text-ink-muted">
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium text-ink">Konto demo</p>
              <button
                className={buttonClass('secondary', 'h-8 px-3 text-xs')}
                onClick={() => {
                  setEmail('demo@caterfoodex.pl')
                  setPassword('CaterDemo2026')
                }}
                type="button"
              >
                Wpisz dane demo
              </button>
            </div>
            <dl className="mt-2 grid grid-cols-[3.5rem_1fr] gap-y-1">
              <dt>Login</dt>
              <dd className="font-medium text-ink">demo@caterfoodex.pl</dd>
              <dt>Hasło</dt>
              <dd className="font-medium text-ink">CaterDemo2026</dd>
            </dl>
            <p className="mt-2.5 text-xs">
              Demo jest wspólne. Inni widzą wpisane dane do nocnego resetu, więc nie wpisuj
              prawdziwych.
            </p>
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-center text-sm text-rail-muted">
        <p>Tomasz Zapiór, demo portfolio. Klienci i zamówienia są wymyślone.</p>
        <a
          className="inline-flex min-h-8 items-center gap-1.5 rounded-sm px-2 font-medium text-rail-ink underline decoration-rail-muted/60 underline-offset-4 transition-colors hover:decoration-rail-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper-bright"
          href={REPO_URL}
          rel="noreferrer"
          target="_blank"
        >
          <Code2 aria-hidden="true" className="size-4" />
          Zobacz kod na GitHubie
        </a>
      </div>
    </main>
  )
}
