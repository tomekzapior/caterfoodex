import { fieldText, parseField } from '../../lib/numbers'
import { containsProfanity, PROFANITY_MESSAGE } from '../../lib/profanity'
import { Plus, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { saveDish } from '../../lib/api'
import {
  dishFoodCostFromRecipe,
  foodCostUnit,
  formatPLN,
  formatQty,
  unitLabel,
} from '../../lib/calc'
import type { Category, DishWithRecipe, Ingredient, UnitType } from '../../lib/types'
import { Button } from '../Button'
import { Field, inputClass } from '../Field'
import { Modal } from '../Modal'

const unitOptions: { value: UnitType; label: string }[] = [
  { value: 'kilo', label: 'kilogram (kg)' },
  { value: 'liter', label: 'litr (l)' },
  { value: 'piece', label: 'sztuka (szt)' },
]

interface RecipeRow {
  ingredient_id: string
  quantity: string
}

export function DishModal({
  dish,
  categories,
  ingredients,
  open,
  onClose,
  onSaved,
}: {
  dish: DishWithRecipe | null
  categories: Category[]
  ingredients: Ingredient[]
  open: boolean
  onClose: () => void
  onSaved: () => void | Promise<void>
}) {
  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [unit, setUnit] = useState<UnitType>('kilo')
  const [yieldQty, setYieldQty] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [rows, setRows] = useState<RecipeRow[]>([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(dish?.name ?? '')
    setCategoryId(dish?.category_id ?? categories[0]?.id ?? '')
    setUnit(dish?.unit ?? 'kilo')
    setYieldQty(dish ? fieldText(dish.yield_qty) : '')
    setIsActive(dish?.is_active ?? true)
    setRows(
      dish
        ? dish.recipe.map((row) => ({
            ingredient_id: row.ingredient_id,
            quantity: fieldText(row.quantity),
          }))
        : [],
    )
    setError('')
  }, [open, dish, categories])

  const ingredientById = useMemo(
    () => new Map(ingredients.map((ingredient) => [ingredient.id, ingredient])),
    [ingredients],
  )

  const parsedRows = rows.map((row) => ({
    ...row,
    parsedQty: parseField(row.quantity, 'ingredientQuantity'),
    ingredient: ingredientById.get(row.ingredient_id),
  }))

  const ingredientsWithPrices = parsedRows.flatMap((row) =>
    row.ingredient && row.parsedQty != null
      ? [{ ingredient_id: row.ingredient_id, quantity: row.parsedQty, price: row.ingredient.price }]
      : [],
  )
  const recipeCost = ingredientsWithPrices.length === rows.length
    ? dishFoodCostFromRecipe(ingredientsWithPrices)
    : null

  const category = categories.find((item) => item.id === categoryId)
  const yieldValue = parseField(yieldQty, 'yield')
  const defaultPortionCost =
    category?.default_portion_qty != null && yieldValue != null && recipeCost != null
      ? foodCostUnit(recipeCost, yieldValue, category.default_portion_qty)
      : null

  const selectableIngredients = (currentId: string) =>
    ingredients.filter(
      (ingredient) =>
        (ingredient.is_active || ingredient.id === currentId) &&
        (ingredient.id === currentId ||
          !rows.some((row) => row.ingredient_id === ingredient.id)),
    )

  const handleSave = async () => {
    if (saving) return
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Podaj nazwę dania')
      return
    }
    if (containsProfanity(trimmed)) {
      setError(PROFANITY_MESSAGE)
      return
    }
    if (!categoryId) {
      setError('Wybierz kategorię')
      return
    }
    if (yieldValue == null) {
      setError('Podaj uzysk receptury: liczbę większą od zera, najwyżej z trzema miejscami po przecinku')
      return
    }
    if (unit === 'piece' && category?.default_portion_qty != null &&
        !Number.isInteger(category.default_portion_qty * 2)) {
      setError('Danie liczone w sztukach wymaga kategorii z porcją w całych sztukach albo połówkach')
      return
    }
    if (parsedRows.some((row) => !row.ingredient)) {
      setError('Wybierz surowiec w każdym wierszu lub usuń pusty wiersz')
      return
    }
    if (recipeCost == null) {
      setError('Podaj ilość każdego składnika: liczbę większą od zera, najwyżej z czterema miejscami po przecinku')
      return
    }
    if (recipeCost > 99_999_999.9999) {
      setError('Koszt receptury jest za wysoki. Sprawdź ilości składników i ceny surowców')
      return
    }
    const recipe = ingredientsWithPrices.map(({ ingredient_id, quantity }) => ({ ingredient_id, quantity }))

    setSaving(true)
    setError('')
    try {
      await saveDish({
        id: dish?.id,
        is_active: isActive,
        name: trimmed,
        category_id: categoryId,
        unit,
        yield_qty: yieldValue,
        recipe,
      })
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać dania')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      footer={
        <>
          <Button disabled={saving} onClick={onClose}>Anuluj</Button>
          <Button loading={saving} onClick={() => void handleSave()} variant="primary">
            Zapisz danie
          </Button>
        </>
      }
      onClose={onClose}
      error={error}
      open={open}
      saving={saving}
      title={dish ? 'Edytuj danie' : 'Nowe danie'}
      widthClass="lg:max-w-2xl"
    >
      <div className="flex flex-col gap-4 sm:gap-6">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 max-lg:[&>*:first-child]:col-span-2">
          <Field htmlFor="dish-name" label="Nazwa">
            <input
              className={inputClass}
              id="dish-name"
              onChange={(event) => setName(event.target.value)}
              value={name}
            />
          </Field>
          <Field htmlFor="dish-category" label="Kategoria">
            <select
              className={inputClass}
              id="dish-category"
              onChange={(event) => setCategoryId(event.target.value)}
              value={categoryId}
            >
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
          <Field htmlFor="dish-unit" label="Jednostka dania">
            <select
              className={inputClass}
              id="dish-unit"
              onChange={(event) => setUnit(event.target.value as UnitType)}
              value={unit}
            >
              {unitOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            hint="Na ile jednostek jest cała receptura"
            htmlFor="dish-yield"
            label={`Uzysk receptury (${unitLabel(unit)})`}
          >
            <input
              className={`${inputClass} tabular-nums`}
              id="dish-yield"
              inputMode="decimal"
              onChange={(event) => setYieldQty(event.target.value)}
              placeholder="np. 2,5"
              value={yieldQty}
            />
          </Field>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
              Receptura
            </h3>
            <Button
              className="h-8 px-3"
              onClick={() => setRows((prev) => [...prev, { ingredient_id: '', quantity: '' }])}
              variant="ghost"
            >
              <Plus aria-hidden="true" className="size-4" />
              Dodaj składnik
            </Button>
          </div>

          {rows.length === 0 ? (
            <p className="mt-3 rounded-sm bg-sunken px-4 py-3 text-sm text-ink-muted">
              Danie bez receptury nie wejdzie do zamówienia. Dodaj składniki, a koszt policzy
              się z cen surowców.
            </p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {parsedRows.map((row, index) => {
                const rowCost =
                  row.ingredient && row.parsedQty != null
                    ? row.parsedQty * row.ingredient.price
                    : null
                return (
                  <li className="flex flex-wrap items-center gap-2 max-sm:border-b max-sm:border-line max-sm:pb-3 max-sm:last:border-b-0" key={index}>
                    <select
                      aria-label="Składnik"
                      className={`${inputClass} max-sm:w-full sm:w-auto sm:grow`}
                      onChange={(event) =>
                        setRows((prev) =>
                          prev.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, ingredient_id: event.target.value }
                              : item,
                          ),
                        )
                      }
                      value={row.ingredient_id}
                    >
                      <option disabled value="">
                        Wybierz surowiec
                      </option>
                      {selectableIngredients(row.ingredient_id).map((ingredient) => (
                        <option key={ingredient.id} value={ingredient.id}>
                          {ingredient.name} ({formatPLN(ingredient.price)}/{unitLabel(ingredient.unit)})
                        </option>
                      ))}
                    </select>
                    <div className="relative w-32 shrink-0">
                      <input
                        aria-label="Ilość"
                        className={`${inputClass} pr-10 text-right tabular-nums`}
                        inputMode="decimal"
                        onChange={(event) =>
                          setRows((prev) =>
                            prev.map((item, itemIndex) =>
                              itemIndex === index
                                ? { ...item, quantity: event.target.value }
                                : item,
                            ),
                          )
                        }
                        placeholder="0,00"
                        value={row.quantity}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-ink-faint">
                        {row.ingredient ? unitLabel(row.ingredient.unit) : ''}
                      </span>
                    </div>
                    <span className="shrink-0 text-right text-sm tabular-nums text-ink-muted max-sm:grow sm:w-24">
                      {rowCost != null ? formatPLN(rowCost) : '-'}
                    </span>
                    <button
                      aria-label="Usuń składnik"
                      className="rounded-sm p-1.5 text-ink-faint transition-colors duration-150 hover:bg-sunken hover:text-brick-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
                      onClick={() =>
                        setRows((prev) => prev.filter((_, itemIndex) => itemIndex !== index))
                      }
                      type="button"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 rounded-sm bg-sunken px-4 py-3 text-sm">
            <div className="flex items-baseline gap-2">
              <dt className="text-ink-muted">Koszt receptury</dt>
              <dd className="font-medium tabular-nums text-ink">{recipeCost == null ? '-' : formatPLN(recipeCost)}</dd>
            </div>
            {yieldValue != null && recipeCost != null ? (
              <div className="flex items-baseline gap-2">
                <dt className="text-ink-muted">Koszt 1 {unitLabel(unit)}</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {formatPLN(recipeCost / yieldValue)}
                </dd>
              </div>
            ) : null}
            {defaultPortionCost != null && category?.default_portion_qty != null ? (
              <div className="flex items-baseline gap-2">
                <dt className="text-ink-muted">
                  Porcja {formatQty(category.default_portion_qty, unit)}
                </dt>
                <dd className="font-medium tabular-nums text-ink">
                  {formatPLN(defaultPortionCost)}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>

        {dish ? (
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              checked={isActive}
              className="size-4 accent-[var(--color-pine)]"
              onChange={(event) => setIsActive(event.target.checked)}
              type="checkbox"
            />
            Danie aktywne (dostępne w zamówieniach)
          </label>
        ) : null}

      </div>
    </Modal>
  )
}
