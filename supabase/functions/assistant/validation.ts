import { validQuestion } from './contract.ts'

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

// Do autoryzacji potrzebne jest wcześniejsze auth.getUser. Odczyt identyfikatora nie sprawdza podpisu.
export function verifiedSessionId(token: string): string | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const claims: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (claims && typeof claims === 'object' && 'session_id' in claims &&
      typeof claims.session_id === 'string' && uuid.test(claims.session_id)) {
      return claims.session_id
    }
  } catch {
    return null
  }
  return null
}

export function validateQuestion(body: unknown): string | null {
  if (!body || typeof body !== 'object' || !('question' in body) ||
    typeof body.question !== 'string') return null
  const question = body.question.trim()
  return validQuestion(question) ? question : null
}

// Limit działa też bez Content-Length, np. przy przesyłaniu fragmentami.
export async function readQuestion(req: Request) {
  const maxBytes = 8192
  if (!req.body || Number(req.headers.get('content-length')) > maxBytes) return null
  const reader = req.body.getReader()
  const buffer = new Uint8Array(maxBytes)
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (length + value.length > maxBytes) {
        await reader.cancel()
        return null
      }
      buffer.set(value, length)
      length += value.length
    }
    return validateQuestion(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, length))))
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

// Tak samo jak check_write_rate_limit: zaufany nagłówek Cloudflare, IPv4 /32,
// IPv6 /64. Nigdy nie korzystaj z X-Forwarded-For jako zastępstwa.
export function clientNetwork(headers: Headers): string | null {
  const ip = headers.get('cf-connecting-ip')?.trim()
  if (!ip || !/^[a-f\d:.]+$/i.test(ip)) return null
  if (!ip.includes(':')) {
    const parts = ip.split('.')
    return parts.length === 4 && parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)
      ? ip : null
  }
  try {
    // Parser URL sprawdza składnię i zapisuje też końcówkę IPv4 szesnastkowo.
    const host = new URL('http://[' + ip + ']').hostname.slice(1, -1)
    const [left, right] = host.split('::')
    const start = left ? left.split(':') : []
    const end = right ? right.split(':') : []
    const groups = [...start, ...Array<string>(8 - start.length - end.length).fill('0'), ...end]
    if (groups.slice(0, 6).join(':') === '0:0:0:0:0:ffff') {
      return groups.slice(6).flatMap((hex) => {
        const part = parseInt(hex, 16)
        return [part >> 8, part & 255]
      }).join('.')
    }
    return groups.slice(0, 4).join(':') + '::/64'
  } catch {
    return null
  }
}

export async function hashNetwork(network: string, salt: string) {
  const bytes = new TextEncoder().encode(salt + '\0' + network)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
