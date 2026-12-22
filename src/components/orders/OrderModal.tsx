import {
  ArrowRight,
  Check,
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
  OrderConflictError,
  createOrder,
  deleteOrder,
  recalcOrderPrices,
  setOrderStatus,
  updateOrder,
  updateOrderInternalNotes,
} from '../../lib/api'
import { warsawDate } from '../../lib/analytics'
import { fieldText, parseField } from '../../lib/numbers'
import { containsProfanity, PROFANITY_MESSAGE } from '../../lib/profanity'
import { createDishMatcher } from '../../lib/search'
import type { OrderPayload } from '../../lib/api'
import {
  autoSellingPrice,
  fcLevel,
  foodCostUnit,
  formatPct,
  formatPLN,
  orderTotals,
  recipeStatus,
  plural,
  formatCount,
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
import { OrderStatusBadge } from './OrderStatusBadge'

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
  dishName: string
  wasManual: boolean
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

function itemCountLabel(count: number): string {
  return `${formatCount(count)} ${plural(count, 'pozycja', 'pozycje', 'pozycji')}`
}

export function OrderModal({
  order,
  clients,
  categories,
  dishes,
  open,
  onClose,
  onSaved: refreshOrders,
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
  const [dirty, setDirty] = useState(false)
  const [itemsDirty, setItemsDirty] = useState(false)
  const [notesDirty, setNotesDirty] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [actioning, setActioning] = useState(false)
  const refreshOnClose = useRef(false)
  const actionLockRef = useRef(false)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const itemsScrollRef = useRef<HTMLDivElement>(null)
  const menuScrollRef = useRef<HTMLDivElement>(null)
  const scrollToNewItemRef = useRef(false)

  const editable = order == null || order.status === 'draft' || order.status === 'quoted'

  useEffect(() => {
    if (!open) return

    setClientId(order?.client_id ?? '')
    setEventDate(order?.event_date ?? warsawDate().today)
    setEventTime(order?.event_time?.slice(0, 5) ?? '')
    setGuestCount(order?.guest_count != null ? String(order.guest_count) : '')
    setTargetFc(order ? fieldText(order.target_fc_pct) : '30')
    setDeliveryPrice(order ? fieldText(order.delivery_price) : '0')
    setNotes(order?.notes ?? '')
    setItems(
      order?.items.map((item) => ({
        localId: item.id,
        dishId: item.dish_id,
        quantity: String(item.quantity),
        portionQty: fieldText(item.portion_qty),
        manualPrice:
          item.manual_price_unit == null
            ? null
            : Number(item.manual_price_unit).toFixed(2).replace('.', ','),
        notes: item.notes ?? '',
        snapshotFoodCost: item.food_cost_unit,
        snapshotSellingPrice: item.selling_price_unit,
        snapshotPortionQty: item.portion_qty,
        dishName: item.dish_name,
        wasManual: item.manual_price_unit != null,
      })) ?? [],
    )
    setDishSearch('')
    setDirty(false)
    setItemsDirty(false)
    setNotesDirty(false)
    setError('')
    actionLockRef.current = false
    refreshOnClose.current = false
    scrollToNewItemRef.current = false
    itemsScrollRef.current?.scrollTo({ top: 0 })
    menuScrollRef.current?.scrollTo({ top: 0 })
  }, [open, order])

  useEffect(() => {
    if (!error) return
    errorRef.current?.focus()
    errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [error])

  // Nowa pozycja trafia na koniec listy. Lista przewija się w swoim obszarze, okno stoi w miejscu.
  useEffect(() => {
    if (!scrollToNewItemRef.current) return
    scrollToNewItemRef.current = false
    const list = itemsScrollRef.current
    if (list && list.scrollHeight > list.clientHeight) {
      list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
    }
  }, [items.length])

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )
  const dishById = useMemo(() => new Map(dishes.map((dish) => [dish.id, dish])), [dishes])

  const targetValue = parseField(targetFc, 'target')
  const deliveryValue = parseField(deliveryPrice, 'delivery')
  const parsedGuestCount = parseField(guestCount, 'guests')

  const calculatedItems = useMemo(
    () => items.map((item) => {
      const dish = dishById.get(item.dishId)
      const quantity = parseField(item.quantity, 'quantity')
      const portionQty = parseField(item.portionQty, 'portion')
      const validPortion = portionQty != null &&
        (dish?.unit !== 'piece' || Number.isInteger(portionQty * 2))
      const unitFoodCost = dish && validPortion
        ? foodCostUnit(item.snapshotFoodCost ?? dish.food_cost, item.snapshotPortionQty ?? dish.yield_qty, portionQty)
        : 0
      const keepPrice = !item.wasManual && item.snapshotSellingPrice != null &&
        portionQty === item.snapshotPortionQty && targetValue === order?.target_fc_pct
      const unitSellingPrice = item.manualPrice != null
        ? parseField(item.manualPrice, 'price')
        : keepPrice ? item.snapshotSellingPrice
        : targetValue != null && unitFoodCost > 0 ? autoSellingPrice(unitFoodCost, targetValue) : null

      return { ...item, dish, parsedQuantity: quantity, parsedPortion: portionQty, unitFoodCost, unitSellingPrice }
    }),
    [items, dishById, targetValue, order],
  )

  const pricedItems = calculatedItems.flatMap((item) => {
    const { dish, parsedQuantity, parsedPortion, unitFoodCost, unitSellingPrice } = item
    if (!dish || parsedQuantity == null || parsedPortion == null ||
        unitFoodCost <= 0 || unitFoodCost > 99_999_999.9999 ||
        unitSellingPrice == null || unitSellingPrice <= 0 || unitSellingPrice > 9_999_999_999.99) return []
    return [{
      ...(item.snapshotFoodCost != null ? { id: item.localId } : {}),
      dish_id: item.dishId,
      quantity: parsedQuantity,
      portion_qty: parsedPortion,
      manual_price_unit: item.manualPrice == null ? null : unitSellingPrice,
      notes: item.notes.trim() || null,
      expected_cost: unitFoodCost,
      expected_price: unitSellingPrice,
      expected_unit: dish.unit,
    }]
  })
  const totals = deliveryValue != null && targetValue != null && pricedItems.length === items.length
    ? orderTotals(pricedItems.map((item) => ({
        quantity: item.quantity,
        food_cost_unit: item.expected_cost,
        selling_price_unit: item.expected_price,
      })), deliveryValue)
    : null
  const fcTone = fcLevel(totals?.fcPct ?? 0)
  const fcClasses =
    fcTone === 'good'
      ? 'bg-olive-tint text-olive-text'
      : fcTone === 'ok'
        ? 'bg-amber-tint text-amber-text'
        : 'bg-brick-tint text-brick-text'
  const fcCopy = fcTone === 'good' ? 'dobry poziom' : fcTone === 'ok' ? 'do sprawdzenia' : 'wysoki koszt'

  const orderableDishes = useMemo(
    () =>
      dishes.filter(
        (dish) => dish.is_active && dish.food_cost > 0 && recipeStatus(dish.recipe) === 'complete',
      ),
    [dishes],
  )
  const addedDishIds = new Set(items.map((item) => item.dishId))
  // Karta dań: kategorie w kolejności z kuchni, dania alfabetycznie. Dodane danie zostaje na liście,
  // żeby pozostałe nie przesuwały się pod kursorem.
  const menuGroups = useMemo(() => {
    // Tekst trafia w nazwę dania albo w całą kategorię.
    const matches = createDishMatcher(dishSearch)
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]))
    const matching = orderableDishes
      .filter((dish) => matches(dish.name, categoryNames.get(dish.category_id)))
      .sort((left, right) => left.name.localeCompare(right.name, 'pl-PL'))
    return categories
      .map((category) => ({
        id: category.id,
        name: category.name,
        color: category.color,
        dishes: matching.filter((dish) => dish.category_id === category.id),
      }))
      .filter((group) => group.dishes.length > 0)
  }, [categories, dishSearch, orderableDishes])

  const markDirty = () => setDirty(true)
  const markItemsDirty = () => {
    setDirty(true)
    setItemsDirty(true)
  }

  const updateItem = (id: string, patch: Partial<DraftItem>) => {
    setItems((current) =>
      current.map((item) =>
        item.localId === id
          ? { ...item, ...patch }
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
        portionQty: fieldText(portionQty),
        manualPrice: null,
        notes: '',
        snapshotFoodCost: null,
        snapshotSellingPrice: null,
        snapshotPortionQty: null,
        dishName: dish.name,
        wasManual: false,
      },
    ])
    scrollToNewItemRef.current = true
    markItemsDirty()
  }

  const buildPayload = (): OrderPayload | null => {
    if (containsProfanity(notes) ||
        ((!order || itemsDirty) && items.some((item) => containsProfanity(item.notes)))) {
      setError(PROFANITY_MESSAGE)
      return null
    }
    if (!clientId) {
      setError('Wybierz klienta')
      return null
    }
    if (!eventDate) {
      setError('Podaj termin zamówienia')
      return null
    }
    if (guestCount.trim() !== '' && parsedGuestCount == null) {
      setError('Liczba gości musi być dodatnią liczbą całkowitą')
      return null
    }
    if (order?.status === 'quoted' && parsedGuestCount == null) {
      setError('Liczba gości jest wymagana dla wycenionego zamówienia')
      return null
    }
    if (targetValue == null) {
      setError('Docelowy food cost musi być w przedziale 1-100%, najwyżej z dwoma miejscami po przecinku')
      return null
    }
    if (deliveryValue == null) {
      setError('Podaj cenę dostawy: zero albo więcej, najwyżej z dwoma miejscami po przecinku')
      return null
    }
    if (calculatedItems.length === 0) {
      setError('Dodaj co najmniej jedną pozycję menu')
      return null
    }
    if (calculatedItems.some((item) => item.parsedQuantity == null)) {
      setError('Liczba porcji musi być dodatnią liczbą całkowitą')
      return null
    }
    if (calculatedItems.some((item) => item.parsedPortion == null)) {
      setError('Podaj porcję większą od zera, najwyżej z trzema miejscami po przecinku')
      return null
    }
    if (calculatedItems.some((item) => item.dish?.unit === 'piece' &&
      item.parsedPortion != null && !Number.isInteger(item.parsedPortion * 2))) {
      setError('Porcja liczona w sztukach to cała liczba albo połówka, na przykład 3 albo 0,5')
      return null
    }
    if (calculatedItems.some((item) => item.manualPrice != null && item.unitSellingPrice == null)) {
      setError('Podaj dodatnią cenę ręczną do dwóch miejsc po przecinku')
      return null
    }
    if (!totals || totals.total > Number.MAX_SAFE_INTEGER / 100 || totals.foodCost > Number.MAX_SAFE_INTEGER / 100) {
      setError('Sprawdź zakres ilości i cen. Koszt i cena porcji muszą być dodatnie po zaokrągleniu.')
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
      items: pricedItems,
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

  const showActionError = (err: unknown, fallback: string) => {
    if (err instanceof OrderConflictError) refreshOnClose.current = true
    setError(err instanceof Error ? err.message : fallback)
  }

  const requestClose = () => {
    if (actionLockRef.current) return
    if (dirty && !window.confirm('Odrzucić niezapisane zmiany w zamówieniu?')) return
    onClose()
    if (refreshOnClose.current) void refreshOrders()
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
        await updateOrder(order, updatePayload)
      } else {
        await createOrder(payload)
      }
      await refreshOrders()
      onClose()
    } catch (err) {
      showActionError(err, 'Nie udało się zapisać zamówienia')
    } finally {
      finishAction()
    }
  }

  const handleNotesSave = async () => {
    if (!order || !notesDirty) return
    if (containsProfanity(notes)) {
      setError(PROFANITY_MESSAGE)
      return
    }
    if (!beginAction()) return

    setSaving(true)
    setError('')
    try {
      await updateOrderInternalNotes(order, notes.trim() || null)
      await refreshOrders()
      onClose()
    } catch (err) {
      showActionError(err, 'Nie udało się zapisać notatek')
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
      await setOrderStatus(order, status)
      await refreshOrders()
      onClose()
    } catch (err) {
      showActionError(err, 'Nie udało się zmienić statusu')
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
      await deleteOrder(order)
      await refreshOrders()
      onClose()
    } catch (err) {
      showActionError(err, 'Nie udało się usunąć szkicu')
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
      await recalcOrderPrices(order)
      await refreshOrders()
      onClose()
    } catch (err) {
      showActionError(err, 'Nie udało się przeliczyć cen')
    } finally {
      finishAction()
    }
  }

  const transition = order ? nextStatus[order.status] : undefined
  const canCancel = order?.status === 'quoted' || order?.status === 'confirmed'
  const busy = saving || actioning
  const hasItems = calculatedItems.length > 0
  const textAreaClass = inputClass.replace('h-9 ', '')
  const cellInput = `${inputClass.replace('h-9 ', 'h-8 ').replace('px-3 ', 'px-2 ')} text-right tabular-nums`
  const cellCaption = 'mb-1 block text-xs text-ink-faint lg:hidden'
  const thClass =
    'sticky top-0 z-10 bg-surface px-2 py-2.5 text-xs font-medium uppercase tracking-[0.04em] text-ink-muted shadow-[inset_0_-1px_0_var(--color-line)]'
  const totalLabel = 'text-xs text-ink-muted'
  const totalValue = 'mt-0.5 text-base font-semibold tracking-tight tabular-nums text-ink'

  return (
    <Modal
      bodyClass="flex min-h-0 grow flex-col overflow-y-auto xl:overflow-hidden"
      footer={
        <>
          {order ? (
            <div className="mr-auto flex flex-wrap items-center gap-2 max-sm:contents">
              {editable ? (
                <Button
                  className="max-lg:h-10"
                  disabled={actioning || dirty}
                  onClick={() => void handleRecalculate()}
                  title="Zapisane pozycje mają ceny z dnia wyceny. Przeliczenie podstawia aktualne ceny surowców."
                  variant="secondary"
                >
                  <RefreshCcw aria-hidden="true" className="size-4" />
                  <span>
                    Przelicz<span className="max-sm:hidden"> według aktualnych cen</span>
                  </span>
                </Button>
              ) : null}
              {transition ? (
                <Button
                  className="max-lg:h-10"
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
                  className="max-lg:h-10"
                  disabled={actioning || dirty}
                  onClick={() => void handleStatusChange('cancelled')}
                  variant="danger"
                >
                  <span>
                    Anuluj<span className="max-sm:hidden"> zamówienie</span>
                  </span>
                </Button>
              ) : null}
              {order.status === 'draft' ? (
                <Button
                  className="max-lg:h-10"
                  disabled={actioning}
                  onClick={() => void handleDelete()}
                  variant="danger"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  Usuń szkic
                </Button>
              ) : null}
              {dirty ? (
                <span className="text-xs text-amber-text max-sm:w-full">
                  Zapisz zmiany, żeby zmienić status albo przeliczyć ceny.
                </span>
              ) : null}
            </div>
          ) : null}
          <Button disabled={busy} onClick={requestClose}>
            Zamknij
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
      headerExtra={
        order ? (
          <>
            <OrderStatusBadge status={order.status} />
            <span className="text-xs text-ink-muted max-sm:hidden">
              utworzono {new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw' }).format(new Date(order.created_at))}
            </span>
            <Button
              aria-label="Podgląd oferty"
              className="ml-auto max-lg:h-10 max-sm:px-2.5"
              disabled={busy}
              onClick={handlePreview}
              variant="ghost"
            >
              <ExternalLink aria-hidden="true" className="size-4" />
              <span className="max-sm:hidden">Podgląd oferty</span>
            </Button>
          </>
        ) : null
      }
      onClose={requestClose}
      open={open}
      panelClass="lg:h-[min(58rem,92dvh)] xl:h-[min(54rem,90dvh)]"
      title={order ? order.order_number : 'Nowe zamówienie'}
      widthClass={
        editable ? 'lg:max-w-[56rem] xl:max-w-[80rem]' : 'lg:max-w-[56rem] xl:max-w-[72rem]'
      }
    >
      {error ? (
        <p
          className="mx-4 mt-4 shrink-0 rounded-sm bg-brick-tint px-3 py-2 text-sm text-brick-text outline-none lg:mx-6"
          ref={errorRef}
          role="alert"
          tabIndex={-1}
        >
          {error}
        </p>
      ) : null}

      <div className="grid shrink-0 grid-cols-2 gap-3 px-4 py-4 lg:grid-cols-4 lg:px-6 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_repeat(2,minmax(0,1.25fr))]">
        <div className="col-span-2 xl:col-span-1">
          <Field htmlFor="order-client" label="Klient">
            <select
              className={`${inputClass} max-lg:h-10`}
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
        <Field htmlFor="order-date" label="Termin">
          <input
            className={`${inputClass} max-lg:h-10 tabular-nums`}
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
            className={`${inputClass} max-lg:h-10 tabular-nums`}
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
        <Field htmlFor="order-guests" label="Liczba gości">
          <input
            className={`${inputClass} max-lg:h-10 tabular-nums`}
            disabled={!editable}
            id="order-guests"
            inputMode="numeric"
            onChange={(event) => {
              setGuestCount(event.target.value)
              markDirty()
            }}
            type="text"
            value={guestCount}
          />
        </Field>
        <Field htmlFor="order-target" label="Docelowy food cost (%)">
          <input
            className={`${inputClass} max-lg:h-10 tabular-nums`}
            disabled={!editable}
            id="order-target"
            inputMode="decimal"
            onChange={(event) => {
              setTargetFc(event.target.value)
              markItemsDirty()
            }}
            type="text"
            value={targetFc}
          />
        </Field>
        <div className="max-lg:col-span-2">
        <Field htmlFor="order-delivery" label="Dostawa netto (zł)">
          <input
            className={`${inputClass} max-lg:h-10 tabular-nums`}
            disabled={!editable}
            id="order-delivery"
            inputMode="decimal"
            onChange={(event) => {
              setDeliveryPrice(event.target.value)
              markDirty()
            }}
            type="text"
            value={deliveryPrice}
          />
        </Field>
        </div>
      </div>

      <div
        className={`flex flex-col border-t border-line xl:grid xl:min-h-0 xl:grow ${
          editable ? 'xl:grid-cols-[minmax(0,1fr)_25rem]' : ''
        }`}
      >
        {editable ? (
          <section
            aria-labelledby="order-menu-heading"
            className="flex flex-col border-b border-line bg-bg xl:order-last xl:min-h-0 xl:border-b-0 xl:border-l"
          >
            <div className="shrink-0 px-4 pb-3 pt-4 lg:px-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-display text-base leading-tight text-ink" id="order-menu-heading">
                  Karta dań
                </h3>
                <span className="text-xs tabular-nums text-ink-muted">
                  {items.length} z {orderableDishes.length} w zamówieniu
                </span>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Kliknij danie, żeby dodać je do zamówienia.
              </p>
              <div className="relative mt-3">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
                />
                <input
                  aria-label="Szukaj dania do dodania"
                  className={`${inputClass} max-lg:h-10 pl-9`}
                  onChange={(event) => setDishSearch(event.target.value)}
                  placeholder="Szukaj dania lub kategorii"
                  type="search"
                  value={dishSearch}
                />
              </div>
              <div
                aria-hidden="true"
                className="mt-3 flex items-center justify-between pr-7 text-xs text-ink-faint"
              >
                <span>Danie</span>
                <span>Koszt surowców</span>
              </div>
            </div>

            <div
              className="max-h-60 overflow-y-auto px-2 pb-3 lg:px-3 xl:max-h-none xl:min-h-0 xl:grow"
              ref={menuScrollRef}
            >
              {menuGroups.length > 0 ? (
                menuGroups.map((group) => (
                  <div aria-label={group.name} key={group.id} role="group">
                    <p className="sticky top-0 z-10 flex items-center gap-2 bg-bg px-2 py-1.5 text-xs font-medium text-ink-muted">
                      <span
                        aria-hidden="true"
                        className="size-2 rounded-full"
                        style={{ backgroundColor: group.color ?? 'var(--color-line)' }}
                      />
                      {group.name}
                    </p>
                    <ul>
                      {group.dishes.map((dish) => {
                        const added = addedDishIds.has(dish.id)
                        return (
                          <li key={dish.id}>
                            <button
                              aria-label={
                                added ? `${dish.name}, już w zamówieniu` : `Dodaj ${dish.name}`
                              }
                              className="flex min-h-9 w-full items-center gap-3 rounded-sm px-2 py-1.5 text-left text-sm transition-colors enabled:hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine disabled:cursor-default max-lg:min-h-10"
                              disabled={added}
                              onClick={() => addDish(dish)}
                              type="button"
                            >
                              <span
                                className={`min-w-0 grow truncate ${
                                  added ? 'text-ink-faint' : 'font-medium text-ink'
                                }`}
                              >
                                {dish.name}
                              </span>
                              <span
                                className={`shrink-0 text-xs tabular-nums ${
                                  added ? 'text-ink-faint' : 'text-ink-muted'
                                }`}
                              >
                                {formatPLN(dish.food_cost / dish.yield_qty)}/{unitLabel(dish.unit)}
                              </span>
                              {added ? (
                                <Check aria-hidden="true" className="size-4 shrink-0 text-olive-text" />
                              ) : (
                                <Plus aria-hidden="true" className="size-4 shrink-0 text-pine" />
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))
              ) : (
                <p className="px-2 py-2 text-sm text-ink-muted">
                  {orderableDishes.length === 0
                    ? 'Brak aktywnych dań z kompletną recepturą. Dodaj je w zakładce Kuchnia.'
                    : 'Nie znaleziono pasujących dań.'}
                </p>
              )}
            </div>
          </section>
        ) : null}

        <section aria-labelledby="order-items-heading" className="flex flex-col xl:min-h-0">
          <div className="flex shrink-0 items-baseline justify-between gap-3 px-4 pb-2 pt-4 lg:px-6">
            <h3 className="font-display text-base leading-tight text-ink" id="order-items-heading">
              Pozycje zamówienia
            </h3>
            <span className="text-xs tabular-nums text-ink-muted">{itemCountLabel(items.length)}</span>
          </div>

          {hasItems ? (
            <div className="overflow-auto xl:min-h-0 xl:grow" ref={itemsScrollRef}>
              <table className="w-full border-collapse max-lg:block lg:min-w-[52rem] lg:table-fixed">
                <thead className="max-lg:hidden">
                  <tr>
                    <th className={`${thClass} pl-6 text-left`}>Danie</th>
                    <th className={`${thClass} w-24 text-right`}>Porcje</th>
                    <th className={`${thClass} w-28 text-right`}>Porcja</th>
                    <th className={`${thClass} w-24 text-right`}>Koszt</th>
                    <th className={`${thClass} text-right ${editable ? 'w-36' : 'w-28'}`}>
                      Cena netto
                    </th>
                    <th className={`${thClass} w-28 text-right`}>Wartość</th>
                    <th className={`${thClass} w-16 text-right ${editable ? '' : 'pr-6'}`}>FC</th>
                    {editable ? <th className={`${thClass} w-12 pr-4`} /> : null}
                  </tr>
                </thead>
                <tbody className="max-lg:block">
                  {calculatedItems.map((item) => {
                    const dish = item.dish
                    const category = dish ? categoryById.get(dish.category_id) : undefined
                    const lineTotal = item.parsedQuantity != null && item.unitSellingPrice != null
                      ? item.parsedQuantity * item.unitSellingPrice : null
                    const itemFcPct =
                      item.unitSellingPrice != null && item.unitSellingPrice > 0
                        ? (item.unitFoodCost / item.unitSellingPrice) * 100
                        : 0
                    const itemFcTone = fcLevel(itemFcPct)
                    const isManual = item.manualPrice != null
                    return (
                      <tr
                        className="border-b border-line align-middle last:border-b-0 max-lg:grid max-lg:grid-cols-[1fr_1fr_1fr_auto] max-lg:gap-x-3 max-lg:gap-y-2 max-lg:px-4 max-lg:py-3"
                        key={item.localId}
                      >
                        <td className="py-2 max-lg:col-span-3 max-lg:col-start-1 max-lg:row-start-1 max-lg:py-0 lg:pl-6 lg:pr-2">
                          <p className="text-sm font-medium leading-tight text-ink lg:truncate">
                            {item.dishName}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-faint">
                            {category?.name ?? 'Bez kategorii'}
                            {isManual ? ', cena ręczna' : ''}
                          </p>
                        </td>
                        <td className="max-lg:col-start-1 max-lg:row-start-2 lg:px-2 lg:py-2">
                          <span className={cellCaption}>Porcje</span>
                          <input
                            aria-label={`Liczba porcji: ${item.dishName}`}
                            className={cellInput}
                            disabled={!editable}
                            inputMode="numeric"
                            onChange={(event) =>
                              updateItem(item.localId, { quantity: event.target.value })
                            }
                            type="text"
                            value={item.quantity}
                          />
                        </td>
                        <td className="max-lg:col-start-2 max-lg:row-start-2 lg:px-2 lg:py-2">
                          <span className={cellCaption}>Porcja</span>
                          <div className="relative">
                            <input
                              aria-label={`Wielkość porcji: ${item.dishName}`}
                              className={`${cellInput} pr-8`}
                              disabled={!editable}
                              inputMode="decimal"
                              onChange={(event) =>
                                updateItem(item.localId, { portionQty: event.target.value })
                              }
                              type="text"
                              value={item.portionQty}
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-ink-faint">
                              {dish ? unitLabel(dish.unit) : ''}
                            </span>
                          </div>
                        </td>
                        <td className="text-sm tabular-nums text-ink-muted max-lg:col-start-1 max-lg:row-start-3 lg:px-2 lg:py-2 lg:text-right">
                          <span className={cellCaption}>Koszt porcji</span>
                          {item.unitFoodCost > 0 ? formatPLN(item.unitFoodCost) : '-'}
                        </td>
                        <td className="max-lg:col-span-2 max-lg:col-start-3 max-lg:row-start-2 lg:px-2 lg:py-2">
                          <span className={cellCaption}>Cena netto</span>
                          <div className="relative">
                            {editable && isManual ? (
                              // Przycisk leży w polu, więc pole ma zawsze tę samą szerokość co nagłówek kolumny.
                              <button
                                aria-label={`Przywróć cenę automatyczną: ${item.dishName}`}
                                className="absolute inset-y-0 left-0.5 my-auto inline-flex size-7 items-center justify-center rounded-[4px] text-amber-text transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
                                onClick={() => updateItem(item.localId, { manualPrice: null })}
                                title="Przywróć cenę automatyczną"
                                type="button"
                              >
                                <RotateCcw aria-hidden="true" className="size-3.5" />
                              </button>
                            ) : null}
                            <input
                              aria-label={`Cena netto za porcję: ${item.dishName}`}
                              autoComplete="off"
                              className={`${cellInput} ${editable ? 'pl-8' : ''} ${isManual ? 'border-amber-text bg-amber-tint' : ''}`}
                              disabled={!editable}
                              inputMode="decimal"
                              onChange={(event) =>
                                updateItem(item.localId, { manualPrice: event.target.value })
                              }
                              type="text"
                              value={
                                item.manualPrice == null
                                  ? item.unitSellingPrice != null
                                    ? item.unitSellingPrice.toFixed(2).replace('.', ',')
                                    : ''
                                  : item.manualPrice
                              }
                            />
                          </div>
                        </td>
                        <td className="text-sm font-medium tabular-nums text-ink max-lg:col-span-2 max-lg:col-start-3 max-lg:row-start-3 max-lg:text-right lg:px-2 lg:py-2 lg:text-right">
                          <span className={cellCaption}>Wartość</span>
                          {lineTotal != null ? formatPLN(lineTotal) : '-'}
                        </td>
                        <td
                          className={`text-xs tabular-nums max-lg:col-start-2 max-lg:row-start-3 max-lg:text-sm lg:py-2 lg:pl-2 lg:text-right ${
                            editable ? 'lg:pr-2' : 'lg:pr-6'
                          } ${
                            itemFcTone === 'good'
                              ? 'text-olive-text'
                              : itemFcTone === 'ok'
                                ? 'text-amber-text'
                                : 'text-brick-text'
                          }`}
                        >
                          <span className={cellCaption}>Food cost</span>
                          {item.unitSellingPrice != null && item.unitSellingPrice > 0 ? formatPct(itemFcPct) : '-'}
                        </td>
                        {editable ? (
                          <td className="text-right max-lg:col-start-4 max-lg:row-start-1 lg:py-2 lg:pl-2 lg:pr-4">
                            <button
                              aria-label={`Usuń ${item.dishName}`}
                              className="inline-flex size-8 items-center justify-center rounded-sm text-ink-faint transition-colors hover:bg-brick-tint hover:text-brick-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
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
          ) : (
            <div className="flex items-center justify-center px-6 py-8 text-center xl:grow">
              <p className="text-sm text-ink-muted">
                Kliknij danie w karcie dań. Cena policzy się z kosztu receptury i docelowego food
                cost.
              </p>
            </div>
          )}

          <div className="shrink-0 border-t border-line px-4 py-3 lg:px-6">
            <label className="text-xs font-medium text-ink-muted" htmlFor="order-notes">
              Notatki wewnętrzne
            </label>
            <textarea
              className={`${textAreaClass} mt-2 h-14 resize-none py-2`}
              disabled={busy}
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
          </div>
        </section>
      </div>

      <dl
        aria-label="Podsumowanie wyceny, kwoty netto"
        className="grid shrink-0 grid-cols-2 gap-x-6 gap-y-3 border-t border-line bg-sunken px-4 py-3 lg:flex lg:flex-wrap lg:items-end lg:gap-x-10 lg:px-6"
      >
        <div>
          <dt className={totalLabel}>Koszt surowców</dt>
          <dd className={totalValue}>{totals ? formatPLN(totals.foodCost) : '-'}</dd>
        </div>
        <div>
          <dt className={totalLabel}>Wartość menu</dt>
          <dd className={totalValue}>{totals ? formatPLN(totals.itemsRevenue) : '-'}</dd>
        </div>
        <div>
          <dt className={totalLabel}>Dostawa</dt>
          <dd className={totalValue}>
            {deliveryValue != null ? formatPLN(deliveryValue) : '-'}
          </dd>
        </div>
        <div>
          <dt className={totalLabel}>Marża</dt>
          <dd className={totalValue}>
            {totals ? formatPLN(totals.margin) : '-'}
            {hasItems && totals ? (
              <span className="ml-1.5 text-xs font-normal text-ink-muted">
                {formatPct(totals.marginPct)}
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt className={totalLabel}>Food cost</dt>
          <dd className="mt-0.5">
            {hasItems && totals ? (
              <span className={`inline-flex rounded-sm px-2 py-0.5 text-sm font-medium tabular-nums ${fcClasses}`}>
                {formatPct(totals.fcPct)}, {fcCopy}
              </span>
            ) : (
              <span className="text-base font-semibold text-ink-faint">-</span>
            )}
          </dd>
        </div>
        <div className="col-span-2 max-lg:border-t max-lg:border-line max-lg:pt-3 lg:ml-auto lg:text-right">
          <dt className={totalLabel}>Razem netto</dt>
          <dd className="mt-0.5 text-xl font-semibold leading-tight tracking-tight tabular-nums text-ink">
            {totals ? formatPLN(totals.total) : '-'}
          </dd>
        </div>
      </dl>
    </Modal>
  )
}
