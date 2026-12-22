export const MAX_QUESTION_LENGTH = 300

export function questionLength(text: string): number {
  return Array.from(text.trim()).length
}

export function validQuestion(text: string): boolean {
  const count = questionLength(text)
  return count >= 3 && count <= MAX_QUESTION_LENGTH
}

export interface AssistantResponse {
  answer: string
  remaining: number
}

export const assistantErrors = {
  UNAUTHORIZED: [401, 'Zaloguj się ponownie, żeby zadać pytanie.'],
  BAD_REQUEST: [400, 'Pytanie powinno mieć od 3 do 300 znaków.'],
  LIMIT_SESSION: [429, 'W tej sesji wykorzystano już wszystkie 5 pytań.'],
  LIMIT_IP: [429, 'Dziś z tej sieci zadano już 15 pytań. Spróbuj jutro.'],
  LIMIT_GLOBAL: [429, 'Dzienny limit pytań w wersji demo został wyczerpany. Spróbuj jutro.'],
  NOT_CONFIGURED: [503, 'Asystent nie jest jeszcze skonfigurowany.'],
  UPSTREAM_LIMIT: [429, 'Asystent chwilowo nie przyjmuje kolejnych pytań. Spróbuj później.'],
  UPSTREAM: [502, 'Nie udało się uzyskać odpowiedzi. Spróbuj ponownie za chwilę.'],
} as const

export type AssistantErrorCode = keyof typeof assistantErrors

export interface AssistantFailure {
  code: AssistantErrorCode
  message: string
  remaining?: number
}
