import { FunctionsHttpError } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import { askAssistant } from './assistant'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ supabase: { functions: { invoke } } }))

it('wysyła pytanie i zwraca pozostały limit sesji', async () => {
  const data = { answer: '7 zamówień', remaining: 1 }
  invoke.mockResolvedValueOnce({ data, error: null })
  await expect(askAssistant('Ile zamówień?')).resolves.toEqual(data)
  expect(invoke).toHaveBeenCalledWith('assistant', { body: { question: 'Ile zamówień?' } })
})

it('odczytuje JSON błędu z FunctionsHttpError.context', async () => {
  const body = { code: 'LIMIT_IP', message: 'Dzienny limit pytań.', remaining: 2 }
  invoke.mockResolvedValueOnce({ error: new FunctionsHttpError(Response.json(body, { status: 429 })) })
  await expect(askAssistant('Test')).rejects.toMatchObject(body)
})

it('obsługuje 401 bramki oraz błędy transportu', async () => {
  invoke.mockResolvedValueOnce({ error: new FunctionsHttpError(new Response('Unauthorized', { status: 401 })) })
  await expect(askAssistant('Test')).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  invoke.mockResolvedValueOnce({ error: new Error('test') })
  await expect(askAssistant('Test')).rejects.toMatchObject({ code: 'UPSTREAM' })
  invoke.mockRejectedValueOnce(new TypeError())
  await expect(askAssistant('Test')).rejects.toMatchObject({ code: 'UPSTREAM' })
})
