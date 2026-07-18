import { useEffect, useState } from 'react'
import { createCategory, updateCategory } from '../../lib/api'
import type { Category } from '../../lib/types'
import { Button } from '../Button'
import { Field, inputClass } from '../Field'
import { Modal } from '../Modal'

const palette = ['#C08A3E', '#B05A4A', '#8D6A88', '#7A8A5A', '#B57782', '#5E8E8A', '#C07B4A', '#828A96']

export function CategoryModal({
  category,
  open,
  onClose,
  onSaved,
}: {
  category: Category | null
  open: boolean
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string>(palette[0])
  const [portion, setPortion] = useState('')
  const [sortOrder, setSortOrder] = useState('0')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(category?.name ?? '')
    setColor(category?.color ?? palette[0])
    setPortion(category?.default_portion_qty != null ? String(category.default_portion_qty) : '')
    setSortOrder(String(category?.sort_order ?? 0))
    setError('')
  }, [open, category])

  const handleSave = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Podaj nazwę kategorii')
      return
    }
    const portionValue = portion.trim() === '' ? null : Number(portion.replace(',', '.'))
    if (portionValue != null && (Number.isNaN(portionValue) || portionValue <= 0)) {
      setError('Domyślna porcja musi być liczbą większą od zera')
      return
    }
    setSaving(true)
    setError('')
    try {
      const input = {
        name: trimmed,
        color,
        sort_order: Number(sortOrder) || 0,
        default_portion_qty: portionValue,
      }
      if (category) {
        await updateCategory(category.id, input)
      } else {
        await createCategory(input)
      }
      onSaved()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się zapisać kategorii')
    } finally {
      setSaving(false)
    }
  }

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
      title={category ? 'Edytuj kategorię' : 'Nowa kategoria'}
      widthClass="md:max-w-md"
    >
      <div className="flex flex-col gap-5">
        <Field htmlFor="category-name" label="Nazwa">
          <input
            className={inputClass}
            id="category-name"
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        </Field>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-ink-muted">Kolor</span>
          <div className="flex flex-wrap gap-2">
            {palette.map((swatch) => (
              <button
                aria-label={`Kolor ${swatch}`}
                aria-pressed={color === swatch}
                className={`size-8 rounded-sm border transition-shadow duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-copper focus-visible:ring-offset-2 ${
                  color === swatch ? 'border-ink shadow-[inset_0_0_0_2px_var(--color-surface)]' : 'border-line'
                }`}
                key={swatch}
                onClick={() => setColor(swatch)}
                style={{ backgroundColor: swatch }}
                type="button"
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field
            hint="W jednostce dania, np. 0,35"
            htmlFor="category-portion"
            label="Domyślna porcja"
          >
            <input
              className={inputClass}
              id="category-portion"
              inputMode="decimal"
              onChange={(event) => setPortion(event.target.value)}
              placeholder="np. 0,35"
              value={portion}
            />
          </Field>
          <Field htmlFor="category-sort" label="Kolejność">
            <input
              className={`${inputClass} tabular-nums`}
              id="category-sort"
              inputMode="numeric"
              onChange={(event) => setSortOrder(event.target.value)}
              value={sortOrder}
            />
          </Field>
        </div>

        {error ? (
          <p className="rounded-sm bg-brick-tint px-3 py-2 text-xs text-brick-text" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}
