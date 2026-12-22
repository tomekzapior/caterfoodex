import { fieldText, parseField } from '../../lib/numbers'
import { containsProfanity, PROFANITY_MESSAGE } from '../../lib/profanity'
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
  onSaved: () => void | Promise<void>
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
    setPrice(ingredient ? fieldText(ingredient.price) : '')
    setIsActive(ingredient?.is_active ?? true)
    setError('')
  }, [open, ingredient])

  const priceValue = parseField(price, 'ingredientPrice')

  const handleSave = async () => {
    if (saving) return
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Podaj nazwę surowca')
      return
    }
    if (containsProfanity(trimmed)) {
      setError(PROFANITY_MESSAGE)
      return
    }
    if (priceValue == null) {
      setError('Podaj cenę: zero albo więcej, najwyżej z czterema miejscami po przecinku')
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
      await onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać surowca')
    } finally {
      setSaving(false)
    }
  }

  const priceChanged = ingredient != null && priceValue != null && priceValue !== ingredient.price

  return (
    <Modal
      footer={
        <>
          <Button disabled={saving} onClick={onClose}>Anuluj</Button>
          <Button loading={saving} onClick={() => void handleSave()} variant="primary">
            Zapisz
          </Button>
        </>
      }
      onClose={onClose}
      error={error}
      open={open}
      saving={saving}
      title={ingredient ? 'Edytuj surowiec' : 'Nowy surowiec'}
      widthClass="lg:max-w-md"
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
              className="size-4 accent-[var(--color-pine)]"
              onChange={(event) => setIsActive(event.target.checked)}
              type="checkbox"
            />
            Surowiec aktywny
          </label>
        ) : null}

      </div>
    </Modal>
  )
}
