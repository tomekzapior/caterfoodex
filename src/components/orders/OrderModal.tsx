import {
  ArrowRight,
  ExternalLink,
  Plus,
  RefreshCcw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createOrder,
  deleteOrder,
  recalcOrderPrices,
  setOrderStatus,
  updateOrder,
  updateOrderInternalNotes,
} from '../../lib/api'
import type { OrderPayload } from '../../lib/api'
import {
  autoSellingPrice,
  fcLevel,
  foodCostUnit,
  formatPct,
  formatPLN,
  orderTotals,
  recipeStatus,
  unitLabel,
} from '../../lib/calc'
import type {
  Category,
  Client,
  DishWithRecipe,
  OrderStatus,
  OrderWithItems,
} from '../../lib/types'
import { Button } from '../Button'
import { Field, inputClass } from '../Field'
import { Modal } from '../Modal'
import { OrderStatusBadge, orderStatusLabel } from './OrderStatusBadge'

interface DraftItem {
  localId: string
  dishId: string
  quantity: string
  portionQty: string
  manualPrice: string | null
  notes: string
  snapshotFoodCost: number | null
  snapshotSellingPrice: number | null
  snapshotPortionQty: number | null
  pricingDirty: boolean
}

type ForwardStatus = Exclude<OrderStatus, 'draft'>

const nextStatus: Partial<Record<OrderStatus, { status: ForwardStatus; label: string }>> = {
  draft: { status: 'quoted', label: 'Oznacz jako wycenione' },
  quoted: { status: 'confirmed', label: 'Potwierdź zamówienie' },
  confirmed: { status: 'done', label: 'Oznacz jako zrealizowane' },
}

function localId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`
}

function numberValue(value: string): number {
  return Number(value.trim().replace(',', '.'))
}

function todayInputValue(): string {
  const today = new Date()
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  return today.toISOString().slice(0, 10)
}

export function OrderModal({
  order,
  clients,
  categories,
  dishes,
  open,
  onClose,
  onSaved,
}: {
  order: OrderWithItems | null
  clients: Client[]
  categories: Category[]
  dishes: DishWithRecipe[]
  open: boolean
  onClose: () => void
  onSaved: () => void | Promise<void>
}) {
  const [clientId, setClientId] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [eventTime, setEventTime] = useState('')
  const [guestCount, setGuestCount] = useState('')
  const [targetFc, setTargetFc] = useState('30')
  const [deliveryPrice, setDeliveryPrice] = useState('0')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<DraftItem[]>([])
  const [dishSearch, setDishSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [dirty, setDirty] = useState(false)
  const [itemsDirty, setItemsDirty] = useState(false)
  const [notesDirty, setNotesDirty] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [actioning, setActioning] = useState(false)
  const actionLockRef = useRef(false)
  const errorRef = useRef<HTMLParagraphElement>(null)

  const editable = order == null || order.status === 'draft' || order.status === 'quoted'

  useEffect(() => {
    if (!open) return

    setClientId(order?.client_id ?? clients.find((client) => client.is_active)?.id ?? '')
    setEventDate(order?.event_date ?? todayInputValue())
    setEventTime(order?.event_time?.slice(0, 5) ?? '')
    setGuestCount(order?.guest_count != null ? String(order.guest_count) : '')
    setTargetFc(order ? String(order.target_fc_pct) : '30')
    setDeliveryPrice(order ? String(order.delivery_price) : '0')
    setNotes(order?.notes ?? '')
    setItems(
      order?.items.map((item) => ({
        localId: item.id,
        dishId: item.dish_id,
        quantity: String(item.quantity),
        portionQty: String(item.portion_qty),
        manualPrice:
          item.manual_price_unit == null ? null : String(item.manual_price_unit),
        notes: item.notes ?? '',
        snapshotFoodCost: item.food_cost_unit,
        snapshotSellingPrice: item.selling_price_unit,
        snapshotPortionQty: item.portion_qty,
        pricingDirty: false,
      })) ?? [],
    )
    setDishSearch('')
    setCategoryFilter('all')
    setDirty(false)
    setItemsDirty(false)
    setNotesDirty(false)
    setError('')
    actionLockRef.current = false
  }, [open, order, clients])

  useEffect(() => {
    if (!error) return
    errorRef.current?.focus()
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [error])

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )
  const dishById = useMemo(() => new Map(dishes.map((dish) => [dish.id, dish])), [dishes])

  const targetValue = numberValue(targetFc)
  const deliveryValue = numberValue(deliveryPrice)

  const calculatedItems = useMemo(
    () =>
      items.map((item) => {
        const dish = dishById.get(item.dishId)
        const quantity = numberValue(item.quantity)
        const portionQty = numberValue(item.portionQty)
        const currentFoodCost = dish
          ? foodCostUnit(dish.food_cost, dish.yield_qty, portionQty)
          : 0
        const hasSnapshotBasis =
          item.snapshotFoodCost != null &&
          item.snapshotPortionQty != null &&
          item.snapshotPortionQty > 0
        const unitFoodCost = hasSnapshotBasis
          ? Math.round(
              (item.snapshotFoodCost! / item.snapshotPortionQty!) * portionQty * 10_000,
            ) / 10_000
          : currentFoodCost
        const parsedManual = item.manualPrice == null ? null : numberValue(item.manualPrice)
        const unitSellingPrice =
          parsedManual != null
            ? parsedManual
            : item.pricingDirty || item.snapshotSellingPrice == null
              ? autoSellingPrice(unitFoodCost, targetValue)
              : item.snapshotSellingPrice

        return {
          ...item,
          dish,
          quantity,
          portionQty,
          unitFoodCost,
          unitSellingPrice,
        }
      }),
    [items, dishById, targetValue],
  )

  const totals = orderTotals(
    calculatedItems.map((item) => ({
      quantity: Number.isFinite(item.quantity) ? item.quantity : 0,
      food_cost_unit: Number.isFinite(item.unitFoodCost) ? item.unitFoodCost : 0,
      selling_price_unit: Number.isFinite(item.unitSellingPrice) ? item.unitSellingPrice : 0,
    })),
    Number.isFinite(deliveryValue) ? deliveryValue : 0,
  )
  const fcTone = fcLevel(totals.fcPct)
  const fcClasses =
    fcTone === 'good'
      ? 'bg-olive-tint text-olive-text'
      : fcTone === 'ok'
        ? 'bg-amber-tint text-amber-text'
        : 'bg-brick-tint text-brick-text'
  const fcCopy = fcTone === 'good' ? 'Dobry poziom' : fcTone === 'ok' ? 'Do sprawdzenia' : 'Wysoki koszt'

  const orderableDishes = useMemo(
    () =>
      dishes.filter(
        (dish) => dish.is_active && dish.food_cost > 0 && recipeStatus(dish.recipe) === 'complete',
      ),
    [dishes],
  )
  const normalizedSearch = dishSearch.trim().toLocaleLowerCase('pl-PL')
  const availableDishes = orderableDishes.filter(
    (dish) => !items.some((item) => item.dishId === dish.id),
  )
  const categoryChips = useMemo(() => {
    const counts = new Map<string, number>()
    availableDishes.forEach((dish) => {
      counts.set(dish.category_id, (counts.get(dish.category_id) ?? 0) + 1)
    })
    return categories
      .filter((category) => (counts.get(category.id) ?? 0) > 0)
      .map((category) => ({ category, count: counts.get(category.id) ?? 0 }))
  }, [availableDishes, categories])
  const dishResults = availableDishes
    .filter(
      (dish) =>
        (categoryFilter === 'all' || dish.category_id === categoryFilter) &&
        (normalizedSearch === '' ||
          dish.name.toLocaleLowerCase('pl-PL').includes(normalizedSearch)),
    )
    .sort((left, right) => left.name.localeCompare(right.name, 'pl-PL'))

  const markDirty = () => setDirty(true)
  const markItemsDirty = () => {
    setDirty(true)
    setItemsDirty(true)
  }

  const updateItem = (id: string, patch: Partial<DraftItem>, pricingDirty = false) => {
    setItems((current) =>
      current.map((item) =>
        item.localId === id
          ? { ...item, ...patch, pricingDirty: item.pricingDirty || pricingDirty }
          : item,
      ),
    )
    markItemsDirty()
  }

  const addDish = (dish: DishWithRecipe) => {
    const category = categoryById.get(dish.category_id)
    const portionQty = category?.default_portion_qty ?? 1
    setItems((current) => [
      ...current,
      {
        localId: localId(),
        dishId: dish.id,
        quantity: guestCount || '1',
        portionQty: String(portionQty),
        manualPrice: null,
        notes: '',
        snapshotFoodCost: null,
        snapshotSellingPrice: null,
        snapshotPortionQty: null,
        pricingDirty: true,
      },
    ])
    setDishSearch('')
    markItemsDirty()
  }

  const buildPayload = (): OrderPayload | null => {
    const parsedGuestCount = guestCount.trim() === '' ? null : numberValue(guestCount)
    if (!clientId) {
      setError('Wybierz klienta')
      return null
    }
    if (!eventDate) {
      setError('Podaj datę eventu')
      return null
    }
    if (parsedGuestCount != null && (!Number.isInteger(parsedGuestCount) || parsedGuestCount <= 0)) {
      setError('Liczba gości musi być dodatnią liczbą całkowitą')
      return null
    }
    if (order?.status === 'quoted' && parsedGuestCount == null) {
      setError('Liczba gości jest wymagana dla wycenionego zamówienia')
      return null
    }
    if (!Number.isFinite(targetValue) || targetValue <= 0 || targetValue > 100) {
      setError('Docelowy food cost musi być w przedziale 1-100%')
      return null
    }
    if (!Number.isFinite(deliveryValue) || deliveryValue < 0) {
      setError('Cena dostawy nie może być ujemna')
      return null
    }
    if (calculatedItems.length === 0) {
      setError('Dodaj co najmniej jedną pozycję menu')
      return null
    }
    if (
      calculatedItems.some(
        (item) =>
          !item.dish ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.portionQty) ||
          item.portionQty <= 0 ||
          item.unitFoodCost <= 0 ||
          !Number.isFinite(item.unitSellingPrice) ||
          item.unitSellingPrice <= 0,
      )
    ) {
      setError('Sprawdź ilości, wielkości porcji i ceny wszystkich pozycji')
      return null
    }

    return {
      client_id: clientId,
      event_date: eventDate,
      event_time: eventTime || null,
      guest_count: parsedGuestCount,
      target_fc_pct: targetValue,
      delivery_price: deliveryValue,
      notes: notes.trim() || null,
      items: calculatedItems.map((item) => ({
        ...(item.snapshotFoodCost != null ? { id: item.localId } : {}),
        dish_id: item.dishId,
        quantity: item.quantity,
        portion_qty: item.portionQty,
        manual_price_unit:
          item.manualPrice == null ? null : numberValue(item.manualPrice),
        notes: item.notes.trim() || null,
      })),
    }
  }

  const beginAction = () => {
    if (actionLockRef.current) return false
    actionLockRef.current = true
    return true
  }

  const finishAction = () => {
    actionLockRef.current = false
    setSaving(false)
    setActioning(false)
  }

  const requestClose = () => {
    if (actionLockRef.current) return
    if (dirty && !window.confirm('Odrzucić niezapisane zmiany w zamówieniu?')) return
    onClose()
  }

  const handlePreview = () => {
    if (!order || actionLockRef.current) return
    if (dirty) {
      setError('Zapisz albo odrzuć zmiany przed otwarciem podglądu oferty')
      return
    }
    window.open(`/zamowienia/${order.id}/oferta`, '_blank', 'noopener,noreferrer')
  }

  const handleSave = async () => {
    const payload = buildPayload()
    if (!payload || !beginAction()) return

    setSaving(true)
    setError('')
    try {
      if (order) {
        const updatePayload = itemsDirty ? payload : { ...payload, items: undefined }
        await updateOrder(order.id, updatePayload)
      } else {
        await createOrder(payload)
      }
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać zamówienia')
    } finally {
      finishAction()
    }
  }

  const handleNotesSave = async () => {
    if (!order || !notesDirty || !beginAction()) return

    setSaving(true)
    setError('')
    try {
      await updateOrderInternalNotes(order.id, notes.trim() || null)
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać notatek')
    } finally {
      finishAction()
    }
  }

  const handleStatusChange = async (status: ForwardStatus) => {
    if (!order) return
    if (dirty) {
      setError('Najpierw zapisz zmiany w zamówieniu')
      return
    }
    if (status !== 'cancelled' && guestCount.trim() === '') {
      setError('Podaj liczbę gości przed zmianą statusu')
      return
    }
    if (
      status === 'cancelled' &&
      !window.confirm('Anulować to zamówienie? Tej operacji nie można cofnąć.')
    ) {
      return
    }
    if (!beginAction()) return

    setActioning(true)
    setError('')
    try {
      await setOrderStatus(order.id, status)
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zmienić statusu')
    } finally {
      finishAction()
    }
  }

  const handleDelete = async () => {
    if (!order || !window.confirm('Usunąć ten szkic? Tej operacji nie można cofnąć.')) return
    if (!beginAction()) return

    setActioning(true)
    setError('')
    try {
      await deleteOrder(order.id)
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się usunąć szkicu')
    } finally {
      finishAction()
    }
  }

  const handleRecalculate = async () => {
    if (!order) return
    if (dirty) {
      setError('Najpierw zapisz zmiany, a potem przelicz ceny')
      return
    }
    if (!beginAction()) return

    setActioning(true)
    setError('')
    try {
      await recalcOrderPrices(order.id)
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się przeliczyć cen')
    } finally {
      finishAction()
    }
  }

  const transition = order ? nextStatus[order.status] : undefined
  const canCancel = order?.status === 'quoted' || order?.status === 'confirmed'

  return (
    <Modal
      footer={
        <>
          <Button disabled={saving || actioning} onClick={requestClose}>
            {editable ? 'Anuluj' : 'Zamknij'}
          </Button>
          {editable ? (
            <Button
              disabled={actioning}
              loading={saving}
              onClick={() => void handleSave()}
              variant="primary"
            >
              {order ? 'Zapisz zmiany' : 'Zapisz szkic'}
            </Button>
          ) : order ? (
            <Button
              disabled={!notesDirty || actioning}
              loading={saving}
              onClick={() => void handleNotesSave()}
              variant="primary"
            >
              Zapisz notatki
            </Button>
          ) : null}
        </>
      }
      onClose={requestClose}
      open={open}
      title={order ? order.order_number : 'Nowe zamówienie'}
      widthClass="md:max-w-[880px]"
    >
      <div className="flex flex-col gap-6">
        {order ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-sunken px-4 py-3">
            <div className="flex items-center gap-3">
              <OrderStatusBadge status={order.status} />
              <span className="text-xs text-ink-muted">
                Utworzono {new Intl.DateTimeFormat('pl-PL').format(new Date(order.created_at))}
              </span>
            </div>
            <Button
              className="max-md:h-10"
              disabled={saving || actioning}
              onClick={handlePreview}
              variant="ghost"
            >
              <ExternalLink aria-hidden="true" className="size-4" />
              Podgląd oferty
            </Button>
          </div>
        ) : null}

        {error ? (
          <p
            className="rounded-sm bg-brick-tint px-3 py-2 text-sm text-brick-text outline-none"
            ref={errorRef}
            role="alert"
            tabIndex={-1}
          >
            {error}
          </p>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="md:col-span-2">
            <Field htmlFor="order-client" label="Klient">
              <select
                className={`${inputClass} max-md:h-10`}
                disabled={!editable}
                id="order-client"
                onChange={(event) => {
                  setClientId(event.target.value)
                  markDirty()
                }}
                value={clientId}
              >
                <option disabled value="">
                  Wybierz klienta
                </option>
                {clients
                  .filter((client) => client.is_active || client.id === clientId)
                  .map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
              </select>
            </Field>
          </div>
          <Field htmlFor="order-date" label="Data eventu">
            <input
              className={`${inputClass} max-md:h-10 tabular-nums`}
              disabled={!editable}
              id="order-date"
              onChange={(event) => {
                setEventDate(event.target.value)
                markDirty()
              }}
              type="date"
              value={eventDate}
            />
          </Field>
          <Field htmlFor="order-time" label="Godzina">
            <input
              className={`${inputClass} max-md:h-10 tabular-nums`}
              disabled={!editable}
              id="order-time"
              onChange={(event) => {
                setEventTime(event.target.value)
                markDirty()
              }}
              type="time"
              value={eventTime}
            />
          </Field>
          <Field
            hint="Potrzebna, zanim oznaczysz ofertę jako wycenioną"
            htmlFor="order-guests"
            label="Liczba gości"
          >
            <input
              className={`${inputClass} max-md:h-10 tabular-nums`}
              disabled={!editable}
              id="order-guests"
              inputMode="numeric"
              min="1"
              onChange={(event) => {
                setGuestCount(event.target.value)
                markDirty()
              }}
              type="number"
              value={guestCount}
            />
          </Field>
          <Field htmlFor="order-target" label="Docelowy food cost (%)">
            <input
              className={`${inputClass} max-md:h-10 tabular-nums`}
              disabled={!editable}
              id="order-target"
              inputMode="decimal"
              max="100"
              min="1"
              onChange={(event) => {
                setTargetFc(event.target.value)
                setItems((current) =>
                  current.map((item) =>
                    item.manualPrice == null ? { ...item, pricingDirty: true } : item,
                  ),
                )
                markItemsDirty()
              }}
              type="number"
              value={targetFc}
            />
          </Field>
          <Field htmlFor="order-delivery" label="Dostawa netto (zł)">
            <input
              className={`${inputClass} max-md:h-10 tabular-nums`}
              disabled={!editable}
              id="order-delivery"
              inputMode="decimal"
              min="0"
              onChange={(event) => {
                setDeliveryPrice(event.target.value)
                markDirty()
              }}
              type="number"
              value={deliveryPrice}
            />
          </Field>
          <div className="md:col-span-2 lg:col-span-1" />
        </div>

        <section aria-labelledby="order-items-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3
                className="text-xs font-medium uppercase tracking-[0.04em] text-ink-muted"
                id="order-items-heading"
              >
                Pozycje menu
              </h3>
              <p className="mt-1 text-xs text-ink-faint">
                Zapisane pozycje trzymają ceny z dnia wyceny. Nowe ceny surowców wejdą dopiero po
                przeliczeniu.
              </p>
            </div>
            <span className="text-xs tabular-nums text-ink-muted">
              {items.length} {items.length === 1 ? 'pozycja' : items.length < 5 ? 'pozycje' : 'pozycji'}
            </span>
          </div>

          {editable ? (
            <div className="mt-4 rounded-md border border-line bg-surface p-3">
              <div aria-label="Filtruj dania po kategorii" className="flex flex-wrap gap-1.5" role="group">
                <button
                  aria-pressed={categoryFilter === 'all'}
                  className={`inline-flex h-8 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper ${
                    categoryFilter === 'all'
                      ? 'border-copper/45 bg-copper-tint/70 font-medium text-copper'
                      : 'border-line bg-transparent text-ink-muted hover:border-ink-faint hover:text-ink'
                  }`}
                  onClick={() => setCategoryFilter('all')}
                  type="button"
                >
                  Wszystkie
                  <span className="text-xs tabular-nums opacity-60">{availableDishes.length}</span>
                </button>
                {categoryChips.map(({ category, count }) => (
                  <button
                    aria-pressed={categoryFilter === category.id}
                    className={`inline-flex h-8 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper ${
                      categoryFilter === category.id
                        ? 'border-copper/45 bg-copper-tint/70 font-medium text-copper'
                        : 'border-line bg-transparent text-ink-muted hover:border-ink-faint hover:text-ink'
                    }`}
                    key={category.id}
                    onClick={() =>
                      setCategoryFilter((current) => (current === category.id ? 'all' : category.id))
                    }
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full"
                      style={{ backgroundColor: category.color ?? 'var(--color-line)' }}
                    />
                    {category.name}
                    <span className="text-xs tabular-nums opacity-60">{count}</span>
                  </button>
                ))}
              </div>

              <div className="relative mt-2.5">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
                />
                <input
                  aria-label="Szukaj dania do dodania"
                  className={`${inputClass} max-md:h-10 pl-9`}
                  onChange={(event) => setDishSearch(event.target.value)}
                  placeholder="Szukaj w wybranej grupie"
                  value={dishSearch}
                />
              </div>

              <ul
                aria-label="Dania do dodania"
                className="mt-2 grid max-h-56 gap-1 overflow-y-auto pr-1"
              >
                {dishResults.length > 0 ? (
                  dishResults.map((dish) => {
                    const category = categoryById.get(dish.category_id)
                    return (
                      <li key={dish.id}>
                        <button
                          className="flex min-h-9 w-full items-center justify-between gap-3 rounded-sm px-3 py-1.5 text-left text-sm transition-colors hover:bg-copper-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper max-md:min-h-10"
                          onClick={() => addDish(dish)}
                          type="button"
                        >
                          <span className="flex min-w-0 items-baseline gap-2">
                            <span className="truncate font-medium text-ink">{dish.name}</span>
                            <span className="shrink-0 text-xs text-ink-faint">
                              {category?.name ?? 'Bez kategorii'}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-3">
                            <span className="text-xs tabular-nums text-ink-muted">
                              koszt 1 {unitLabel(dish.unit)}: {formatPLN(dish.food_cost / dish.yield_qty)}
                            </span>
                            <Plus aria-hidden="true" className="size-4 text-copper" />
                          </span>
                        </button>
                      </li>
                    )
                  })
                ) : (
                  <li>
                    <p className="px-3 py-2 text-sm text-ink-muted">
                      {availableDishes.length === 0
                        ? 'Wszystkie dostępne dania są już w zamówieniu.'
                        : 'Brak dania spełniającego filtr. Zmień grupę albo wyszukiwanie.'}
                    </p>
                  </li>
                )}
              </ul>
            </div>
          ) : null}

          {calculatedItems.length === 0 ? (
            <div className="mt-3 rounded-sm bg-sunken px-4 py-4 text-sm text-ink-muted">
              Wyszukaj pierwsze danie. Cena sprzedaży policzy się z kosztu receptury i docelowego
              food cost.
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-md border border-line bg-surface">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr className="border-b border-line">
                    <th className="px-3 py-2.5 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                      Danie
                    </th>
                    <th className="w-20 px-2 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                      Porcje
                    </th>
                    <th className="w-28 px-2 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                      Porcja
                    </th>
                    <th className="w-24 px-2 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                      Koszt
                    </th>
                    <th className="w-32 px-2 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                      Cena netto
                    </th>
                    <th className="w-28 px-2 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                      Wartość
                    </th>
                    <th className="w-16 px-2 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                      FC
                    </th>
                    {editable ? <th className="w-10 px-2 py-2.5" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {calculatedItems.map((item) => {
                    const dish = item.dish
                    const category = dish ? categoryById.get(dish.category_id) : undefined
                    const lineTotal = item.quantity * item.unitSellingPrice
                    const itemFcPct =
                      item.unitSellingPrice > 0
                        ? (item.unitFoodCost / item.unitSellingPrice) * 100
                        : 0
                    const itemFcTone = fcLevel(itemFcPct)
                    const isManual = item.manualPrice != null
                    const cellInput = `${inputClass} h-8 px-2 text-right tabular-nums`
                    return (
                      <tr
                        className="border-b border-line align-middle last:border-b-0"
                        key={item.localId}
                      >
                        <td className="px-3 py-2">
                          <p className="text-sm font-medium leading-tight text-ink">
                            {dish?.name ?? 'Danie niedostępne'}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-faint">
                            {category?.name ?? 'Bez kategorii'}
                            {isManual ? ' · cena ręczna' : ''}
                          </p>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            aria-label={`Liczba porcji: ${dish?.name ?? 'pozycja'}`}
                            className={cellInput}
                            disabled={!editable}
                            inputMode="decimal"
                            min="0.01"
                            onChange={(event) =>
                              updateItem(item.localId, { quantity: event.target.value })
                            }
                            type="number"
                            value={item.quantity}
                          />
                        </td>
                        <td className="px-2 py-2">
                          <div className="relative">
                            <input
                              aria-label={`Wielkość porcji: ${dish?.name ?? 'pozycja'}`}
                              className={`${cellInput} pr-8`}
                              disabled={!editable}
                              inputMode="decimal"
                              min="0.001"
                              onChange={(event) =>
                                updateItem(item.localId, { portionQty: event.target.value }, true)
                              }
                              type="number"
                              value={item.portionQty}
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-ink-faint">
                              {dish ? unitLabel(dish.unit) : ''}
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right text-sm tabular-nums text-ink-muted">
                          {formatPLN(item.unitFoodCost)}
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex items-center justify-end gap-1">
                            <input
                              aria-label={`Cena netto za porcję: ${dish?.name ?? 'pozycja'}`}
                              className={`${cellInput} ${isManual ? 'border-amber-text bg-amber-tint' : ''}`}
                              disabled={!editable}
                              inputMode="decimal"
                              min="0.01"
                              onChange={(event) =>
                                updateItem(item.localId, { manualPrice: event.target.value }, true)
                              }
                              type="number"
                              value={
                                item.manualPrice == null
                                  ? Number.isFinite(item.unitSellingPrice)
                                    ? String(item.unitSellingPrice)
                                    : ''
                                  : item.manualPrice
                              }
                            />
                            {editable && isManual ? (
                              <button
                                aria-label={`Przywróć cenę automatyczną: ${dish?.name ?? 'pozycja'}`}
                                className="inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-copper transition-colors hover:bg-copper-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper"
                                onClick={() => updateItem(item.localId, { manualPrice: null }, true)}
                                title="Przywróć cenę automatyczną"
                                type="button"
                              >
                                <RotateCcw aria-hidden="true" className="size-3.5" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right text-sm font-medium tabular-nums text-ink">
                          {Number.isFinite(lineTotal) ? formatPLN(lineTotal) : '-'}
                        </td>
                        <td
                          className={`px-2 py-2 text-right text-xs tabular-nums ${
                            itemFcTone === 'good'
                              ? 'text-olive-text'
                              : itemFcTone === 'ok'
                                ? 'text-amber-text'
                                : 'text-brick-text'
                          }`}
                        >
                          {item.unitSellingPrice > 0 ? formatPct(itemFcPct) : '-'}
                        </td>
                        {editable ? (
                          <td className="px-2 py-2 text-right">
                            <button
                              aria-label={`Usuń ${dish?.name ?? 'pozycję'}`}
                              className="inline-flex size-8 items-center justify-center rounded-sm text-ink-faint transition-colors hover:bg-brick-tint hover:text-brick-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper"
                              onClick={() => {
                                setItems((current) =>
                                  current.filter((row) => row.localId !== item.localId),
                                )
                                markItemsDirty()
                              }}
                              type="button"
                            >
                              <X aria-hidden="true" className="size-4" />
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="order-summary-heading" className="rounded-md bg-sunken p-4 md:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg leading-tight" id="order-summary-heading">
                Rachunek wyceny
              </h3>
              <p className="mt-1 text-xs text-ink-muted">Kwoty netto, liczone na żywo z pozycji.</p>
            </div>
            <span className={`rounded-sm px-3 py-1.5 text-xs font-medium ${fcClasses}`}>
              FC {formatPct(totals.fcPct)} · {fcCopy}
            </span>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 md:grid-cols-5">
            <div>
              <dt className="text-xs uppercase tracking-[0.04em] text-ink-muted">Koszt surowców</dt>
              <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-ink">
                {formatPLN(totals.foodCost)}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.04em] text-ink-muted">Pozycje</dt>
              <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-ink">
                {formatPLN(totals.itemsRevenue)}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.04em] text-ink-muted">Dostawa</dt>
              <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-ink">
                {formatPLN(Number.isFinite(deliveryValue) ? deliveryValue : 0)}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-[0.04em] text-ink-muted">Marża</dt>
              <dd className="mt-1 text-lg font-semibold tracking-tight tabular-nums text-ink">
                {formatPLN(totals.margin)}
                <span className="ml-1 font-sans text-xs text-ink-muted">
                  ({formatPct(totals.marginPct)})
                </span>
              </dd>
            </div>
            <div className="col-span-2 border-t border-line pt-4 md:col-span-1 md:border-l md:border-t-0 md:pl-4 md:pt-0">
              <dt className="text-xs uppercase tracking-[0.04em] text-ink-muted">Razem</dt>
              <dd className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-ink">
                {formatPLN(totals.total)}
              </dd>
            </div>
          </dl>
        </section>

        <Field htmlFor="order-notes" label="Notatki wewnętrzne">
          <textarea
            className={`${inputClass} h-24 resize-y py-2`}
            disabled={saving || actioning}
            id="order-notes"
            maxLength={2000}
            onChange={(event) => {
              setNotes(event.target.value)
              markDirty()
              setNotesDirty(true)
            }}
            placeholder="Ustalenia z klientem, miejsce dostawy, wariant menu"
            value={notes}
          />
        </Field>

        {order ? (
          <section
            aria-label="Akcje zamówienia"
            className="flex flex-col gap-3 border-t border-line pt-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink">Status: {orderStatusLabel(order.status)}</p>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Status idzie tylko do przodu. Ceny w ofercie zostają takie, jak przy wycenie.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {editable ? (
                  <Button
                    className="max-md:h-10"
                    disabled={actioning || dirty}
                    onClick={() => void handleRecalculate()}
                    variant="secondary"
                  >
                    <RefreshCcw aria-hidden="true" className="size-4" />
                    Przelicz z aktualnych cen
                  </Button>
                ) : null}
                {transition ? (
                  <Button
                    className="max-md:h-10"
                    disabled={actioning || dirty}
                    onClick={() => void handleStatusChange(transition.status)}
                    variant={order.status === 'confirmed' ? 'primary' : 'secondary'}
                  >
                    {transition.label}
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Button>
                ) : null}
                {canCancel ? (
                  <Button
                    className="max-md:h-10"
                    disabled={actioning || dirty}
                    onClick={() => void handleStatusChange('cancelled')}
                    variant="danger"
                  >
                    Anuluj zamówienie
                  </Button>
                ) : null}
                {order.status === 'draft' ? (
                  <Button
                    className="max-md:h-10"
                    disabled={actioning}
                    onClick={() => void handleDelete()}
                    variant="danger"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Usuń szkic
                  </Button>
                ) : null}
              </div>
            </div>
            {dirty ? (
              <p className="text-xs text-amber-text">
                Najpierw zapisz zmiany, potem przelicz ceny albo zmień status.
              </p>
            ) : null}
          </section>
        ) : null}

      </div>
    </Modal>
  )
}
