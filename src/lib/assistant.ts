import { FunctionsHttpError } from '@supabase/supabase-js'
import {
  assistantErrors, type AssistantErrorCode, type AssistantFailure, type AssistantResponse,
} from '../../supabase/functions/assistant/contract'
import { supabase } from './supabase'

export type { AssistantErrorCode, AssistantFailure, AssistantResponse }

export class AssistantError extends Error implements AssistantFailure {
  readonly code: AssistantErrorCode
  readonly remaining?: number

  constructor(code: AssistantErrorCode, message: string = assistantErrors[code][1], remaining?: number) {
    super(message)
    this.name = 'AssistantError'
    this.code = code
    this.remaining = remaining
  }
}

function isCode(value: unknown): value is AssistantErrorCode {
  return typeof value === 'string' && Object.hasOwn(assistantErrors, value)
}

function isRemaining(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 5
}

async function httpError(response: Response) {
  const body: unknown = await response.json().catch(() => null)
  if (body && typeof body === 'object' && 'code' in body && isCode(body.code)) {
    const message = 'message' in body && typeof body.message === 'string' ? body.message : undefined
    const remaining = 'remaining' in body && isRemaining(body.remaining) ? body.remaining : undefined
    return new AssistantError(body.code, message, remaining)
  }
  // Bramka Supabase może odesłać własne 401 przed uruchomieniem funkcji.
  if (response.status === 401) return new AssistantError('UNAUTHORIZED')
  if (response.status === 429) {
    return new AssistantError('UPSTREAM_LIMIT', 'Za dużo zapytań. Spróbuj ponownie za chwilę.')
  }
  return new AssistantError('UPSTREAM')
}

/** Ile pytań zostało w tej sesji według serwera. Zwraca null, gdy nie udało się sprawdzić. */
export async function assistantRemaining(): Promise<number | null> {
  try {
    const { data, error } = await supabase.functions.invoke<{ remaining: unknown }>('assistant', {
      method: 'GET',
    })
    return !error && data && isRemaining(data.remaining) ? data.remaining : null
  } catch {
    return null
  }
}

export async function askAssistant(question: string): Promise<AssistantResponse> {
  try {
    const { data, error } = await supabase.functions.invoke<AssistantResponse>('assistant', {
      body: { question },
    })
    if (error) throw error
    if (data && typeof data.answer === 'string' && data.answer.trim() && isRemaining(data.remaining)) {
      return data
    }
  } catch (error) {
    if (error instanceof FunctionsHttpError && error.context instanceof Response) {
      throw await httpError(error.context)
    }
  }
  throw new AssistantError('UPSTREAM')
}
