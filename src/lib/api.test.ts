import { describe, expect, it, vi } from 'vitest'
import { databaseMessage, updateOrder, updateOrderInternalNotes } from './api'
import { parseField, readNumber } from './numbers'
import { supabase } from './supabase'

vi.mock('./supabase', () => ({ supabase: { rpc: vi.fn() } }))

describe('wpisywanie liczb', () => {
  it.each(['', ' ', 'NaN', 'Infinity', '-1', '1e500', '1.2,3', '1x', '1000000', '0,00001'])(
    'odrzuca nieprawidłową cenę surowca [%s]', (raw) => {
      expect(parseField(raw, 'ingredientPrice')).toBeNull()
    },
  )
  it('odróżnia zero od pustego pola i dopuszcza dwa separatory dziesiętne', () => {
    expect(parseField('0', 'ingredientPrice')).toBe(0)
    expect(parseField(' 12,0123 ', 'ingredientPrice')).toBe(12.0123)
    expect(parseField('12.0123', 'ingredientQuantity')).toBe(12.0123)
    expect(parseField('1,5', 'target')).toBe(1.5)
    expect(parseField('100', 'target')).toBe(100)
  })
  it.each([
    ['target', '0.5'], ['target', '100.01'], ['target', '33.555'], ['price', '10,004'],
    ['price', '0'], ['delivery', '1.001'], ['portion', '0.1234'], ['yield', '1.2345'],
    ['ingredientQuantity', '0'], ['quantity', '0.5'], ['quantity', '100000000'],
    ['guests', '2147483648'], ['sort', ''], ['sort', '1,5'], ['sort', 'abc'],
  ] as const)('pilnuje skali i zakresu pola %s dla %s', (field, value) => {
    expect(parseField(value, field)).toBeNull()
  })
  it.each(['12x', 'NaN', '', null, undefined, {}, true, Infinity])('nie podstawia zera za %s', (value) => {
    expect(() => readNumber(value)).toThrow('pełnej wyceny')
  })
})

describe('komunikaty zapisu', () => {
  it.each([
    [{ code: '23505', message: 'unique constraint "clients_nip_key"' }, 'NIP'],
    [{ message: 'duplicate key value violates unique constraint "ingredients_name_key"' }, 'Surowiec'],
    [{ code: '23505', message: 'categories_name_key' }, 'Kategoria'],
    [{ message: 'Limit demo dla tabeli clients wynosi 200' }, 'limit wpisów'],
    [{ code: 'CF002' }, 'Tekst zawiera niedozwolone słowo. Popraw go i zapisz ponownie.'],
    [{ code: 'CFX_RATE_LIMIT' }, 'Za dużo'],
    [{ code: 'PGRST301' }, 'Sesja wygasła'],
    [{ message: 'JWT expired' }, 'Sesja wygasła'],
    [{ message: 'syntax error' }, 'Nie udało się'],
  ] as const)('tłumaczy odpowiedź %j', (error, expected) => {
    expect(databaseMessage(error, 'Nie udało się')).toContain(expected)
  })

  it('rozpoznaje CF002 także w treści wyniku zapisu notatek', async () => {
    vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
      success: true, error: null, data: { error: 'Błąd zapisu', code: 'CF002' },
      status: 200, statusText: 'OK', count: null,
    })
    const order = { id: 'a', updated_at: '2026-12-01T10:00:00Z' }
    await expect(updateOrderInternalNotes(order, 'Test')).rejects.toThrow(
      'Tekst zawiera niedozwolone słowo. Popraw go i zapisz ponownie.',
    )
  })

  it('przesyła wersję bez utraty mikrosekund i pokazuje pełny komunikat konfliktu', async () => {
    const error = 'Zamówienie zmieniło się w międzyczasie. Zamknij okno i otwórz je ponownie.'
    const order = { id: 'a', updated_at: '2026-12-01T10:00:00.123456Z' }
    const payload = {
      client_id: 'b', event_date: '2026-12-01', event_time: null, delivery_price: 0,
      notes: null, target_fc_pct: 30, guest_count: 2,
    }
    vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
      success: true, error: null, data: { error, code: 'CF001' }, status: 200, statusText: 'OK', count: null,
    })
    await expect(updateOrder(order, payload)).rejects.toThrow(new Error(error))
    expect(supabase.rpc).toHaveBeenCalledWith('update_order', {
      p_order_id: order.id, p_expected_updated_at: order.updated_at, payload,
    })
  })
})
