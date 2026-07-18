import { useEffect, useState } from 'react'
import { createIngredient, updateIngredient } from '../../lib/api'
import type { Ingredient, UnitType } from '../../lib/types'
import { Button } from '../Button'
import { Field, inputClass } from '../Field'
import { Modal } from '../Modal'

const unitOptions: { value: UnitType; label: string }[] = [
  { value: 'kilo', label: 'kilogram (kg)' },
  { value: 'liter', label: 'litr (l)' },
  { value: 'piece', label: 'sztuka (szt)' },
]

export function IngredientModal({
  ingredient,
  open,
  onClose,
  onSaved,
}: {
  ingredient: Ingredient | null
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<UnitType>('kilo')
  const [price, setPrice] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(ingredient?.name ?? '')
    setUnit(ingredient?.unit ?? 'kilo')
    setPrice(ingredient ? String(ingredient.price) : '')
    setIsActive(ingredient?.is_active ?? true)
    setError('')
  }, [open, ingredient])

  const handleSave = async () => {
    const trimmed = name.trim()
    const priceValue = Number(price.replace(',', '.'))
    if (!trimmed) {
      setError('Podaj nazwę surowca')
      return
    }
    if (Number.isNaN(priceValue) || priceValue < 0) {
      setError('Cena musi być liczbą nieujemną')
      return
    }
    setSaving(true)
    setError('')
    try {
      if (ingredient) {
        await updateIngredient(ingredient.id, {
          name: trimmed,
          unit,
          price: priceValue,
          is_active: isActive,
        })
      } else {
        await createIngredient({ name: trimmed, unit, price: priceValue })
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać surowca')
    } finally {
      setSaving(false)
    }
  }

  const priceChanged = ingredient != null && Number(price.replace(',', '.')) !== ingredient.price

  return (
    <Modal
      footer={
        <>
          <Button onClick={onClose}>Anuluj</Button>
          <Button loading={saving} onClick={() => void handleSave()} variant="primary">
            Zapisz
          </Button>
        </>
      }
      onClose={onClose}
      open={open}
      title={ingredient ? 'Edytuj surowiec' : 'Nowy surowiec'}
      widthClass="md:max-w-md"
    >
      <div className="flex flex-col gap-5">
        <Field htmlFor="ingredient-name" label="Nazwa">
          <input
            className={inputClass}
            id="ingredient-name"
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field htmlFor="ingredient-unit" label="Jednostka">
            <select
              className={inputClass}
              id="ingredient-unit"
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
            hint={priceChanged ? 'Zmiana przeliczy koszty dań z tym surowcem' : undefined}
            htmlFor="ingredient-price"
            label="Cena netto za jednostkę"
          >
            <input
              className={`${inputClass} tabular-nums`}
              id="ingredient-price"
              inputMode="decimal"
              onChange={(event) => setPrice(event.target.value)}
              placeholder="np. 18,50"
              value={price}
            />
          </Field>
        </div>

        {ingredient ? (
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              checked={isActive}
              className="size-4 accent-[var(--color-copper)]"
              onChange={(event) => setIsActive(event.target.checked)}
              type="checkbox"
            />
            Surowiec aktywny
          </label>
        ) : null}

        {error ? (
          <p className="rounded-sm bg-brick-tint px-3 py-2 text-xs text-brick-text" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
