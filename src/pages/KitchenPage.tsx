import { LoaderCircle, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { inputClass } from '../components/Field'
import { HeaderIconButton, PageHeader } from '../components/PageHeader'
import {
  SortableTh,
  clickableRowFocus,
  clickableRowProps,
  RowOpenButton,
  compareValues,
  useSort,
} from '../components/SortableTh'
import { Tabs } from '../components/Tabs'
import type { TabDefinition } from '../components/Tabs'
import { CategoryModal } from '../components/kitchen/CategoryModal'
import { DishModal } from '../components/kitchen/DishModal'
import { IngredientModal } from '../components/kitchen/IngredientModal'
import { useKitchenData } from '../components/kitchen/useKitchenData'
import { foodCostUnit, formatPLN, formatQty, plural, recipeStatus, unitLabel } from '../lib/calc'
import { createDishMatcher } from '../lib/search'
import type { Category, DishWithRecipe, Ingredient, RecipeStatus } from '../lib/types'

type TabId = 'dishes' | 'ingredients' | 'categories'
type DishSortKey = 'name' | 'category' | 'recipe' | 'yield' | 'cost' | 'portion'
type IngredientSortKey = 'name' | 'unit' | 'price' | 'used'
type CategorySortKey = 'name' | 'portion' | 'count' | 'order'

const recipeRank: Record<RecipeStatus, number> = { complete: 0, incomplete: 1, missing: 2 }

const kitchenTabs = [
  {
    id: 'dishes',
    label: 'Dania',
    tabId: 'kitchen-tab-dishes',
    panelId: 'kitchen-panel-dishes',
  },
  {
    id: 'ingredients',
    label: 'Surowce',
    tabId: 'kitchen-tab-ingredients',
    panelId: 'kitchen-panel-ingredients',
  },
  {
    id: 'categories',
    label: 'Kategorie',
    tabId: 'kitchen-tab-categories',
    panelId: 'kitchen-panel-categories',
  },
] as const satisfies readonly TabDefinition<TabId>[]

const recipeBadge: Record<RecipeStatus, { label: string; tone: 'olive' | 'amber' | 'neutral' }> = {
  complete: { label: 'Kompletna', tone: 'olive' },
  incomplete: { label: 'Niekompletna', tone: 'amber' },
  missing: { label: 'Brak receptury', tone: 'neutral' },
}

// Receptura może być kompletna, a danie i tak nie trafi do zamówienia, gdy surowce mają cenę 0.
function dishBadge(dish: DishWithRecipe) {
  const status = recipeStatus(dish.recipe)
  return status === 'complete' && dish.food_cost <= 0
    ? { label: 'Brak kosztu', tone: 'amber' as const }
    : recipeBadge[status]
}

const tdClass = 'px-4 py-3 text-sm'

function dishCountLabel(count: number): string {
  return `${count} ${plural(count, 'danie', 'dania', 'dań')}`
}

// Telefon i tablet: zwarta karta zamiast wiersza tabeli, cała karta otwiera edycję.
const cardClass =
  'flex w-full min-w-0 flex-col gap-1 rounded-md border border-line bg-surface px-3.5 py-3 text-left transition-colors active:bg-pine-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine'
const cardListClass = 'mt-4 grid gap-2.5 sm:grid-cols-2 lg:hidden'

export function KitchenPage() {
  const { categories, ingredients, dishes, loading, error, refetch } = useKitchenData()
  const [tab, setTab] = useState<TabId>('dishes')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [dishModal, setDishModal] = useState<{ open: boolean; dish: DishWithRecipe | null }>({
    open: false,
    dish: null,
  })
  const [ingredientModal, setIngredientModal] = useState<{
    open: boolean
    ingredient: Ingredient | null
  }>({ open: false, ingredient: null })
  const [categoryModal, setCategoryModal] = useState<{ open: boolean; category: Category | null }>(
    { open: false, category: null },
  )

  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )

  const { sort: dishSort, toggle: toggleDishSort } = useSort<DishSortKey>('name')
  const { sort: ingredientSort, toggle: toggleIngredientSort } = useSort<IngredientSortKey>('name')
  const { sort: categorySort, toggle: toggleCategorySort } = useSort<CategorySortKey>('order')

  const usedByIngredient = useMemo(() => {
    const counts = new Map<string, number>()
    dishes.forEach((dish) => {
      dish.recipe.forEach((row) => {
        counts.set(row.ingredient_id, (counts.get(row.ingredient_id) ?? 0) + 1)
      })
    })
    return counts
  }, [dishes])

  const query = search.trim().toLowerCase()
  const filteredDishes = useMemo(() => {
    // Tekst trafia w nazwę dania albo w całą kategorię.
    const matches = createDishMatcher(search)
    const matching = dishes.filter((dish) => matches(dish.name, categoryById.get(dish.category_id)?.name))
    const sortValue = (dish: DishWithRecipe) => {
      const category = categoryById.get(dish.category_id)
      switch (dishSort.key) {
        case 'name':
          return dish.name
        case 'category':
          return category?.name ?? null
        case 'recipe':
          return recipeRank[recipeStatus(dish.recipe)]
        case 'yield':
          return dish.yield_qty
        case 'cost':
          return dish.food_cost
        case 'portion':
          return category?.default_portion_qty != null
            ? foodCostUnit(dish.food_cost, dish.yield_qty, category.default_portion_qty)
            : null
      }
    }
    return [...matching].sort((left, right) =>
      compareValues(sortValue(left), sortValue(right), dishSort.dir),
    )
  }, [categoryById, dishSort, dishes, search])
  const filteredIngredients = useMemo(() => {
    const matching = ingredients.filter((ingredient) =>
      ingredient.name.toLowerCase().includes(query),
    )
    const sortValue = (ingredient: Ingredient) =>
      ingredientSort.key === 'name'
        ? ingredient.name
        : ingredientSort.key === 'unit'
          ? unitLabel(ingredient.unit)
          : ingredientSort.key === 'price'
            ? ingredient.price
            : (usedByIngredient.get(ingredient.id) ?? 0)
    return [...matching].sort((left, right) =>
      compareValues(sortValue(left), sortValue(right), ingredientSort.dir),
    )
  }, [ingredientSort, ingredients, query, usedByIngredient])
  const sortedCategories = useMemo(() => {
    const sortValue = (category: Category) =>
      categorySort.key === 'name'
        ? category.name
        : categorySort.key === 'portion'
          ? category.default_portion_qty
          : categorySort.key === 'count'
            ? dishes.filter((dish) => dish.category_id === category.id).length
            : category.sort_order
    return [...categories].sort((left, right) =>
      compareValues(sortValue(left), sortValue(right), categorySort.dir),
    )
  }, [categories, categorySort, dishes])

  const openNew = () => {
    if (tab === 'dishes') setDishModal({ open: true, dish: null })
    if (tab === 'ingredients') setIngredientModal({ open: true, ingredient: null })
    if (tab === 'categories') setCategoryModal({ open: true, category: null })
  }

  const newLabel =
    tab === 'dishes' ? 'Nowe danie' : tab === 'ingredients' ? 'Nowy surowiec' : 'Nowa kategoria'
  const activeKitchenTab = kitchenTabs.find((definition) => definition.id === tab) ?? kitchenTabs[0]
  const kitchenTabsWithCounts = kitchenTabs.map((definition) => ({
    ...definition,
    count:
      definition.id === 'dishes'
        ? dishes.length
        : definition.id === 'ingredients'
          ? ingredients.length
          : categories.length,
  }))

  return (
    <section aria-labelledby="page-title" className="page-fit">
      <PageHeader
        actions={
          <Button disabled={loading || Boolean(error)} onClick={openNew} variant="primary">
            <Plus aria-hidden="true" className="size-4" />
            {newLabel}
          </Button>
        }
        description="Surowce z cenami, receptury i dania w jednym miejscu. Stąd liczy się każda wycena."
        hiddenOnPhone
        title="Kuchnia"
      />

      {/* Telefon: zakładki i ikony akcji w jednym wierszu zamiast tytułu. */}
      <div className="lg:mt-4">
        <Tabs
          active={tab}
          ariaLabel="Sekcje kuchni"
          onChange={(next) => {
            setTab(next)
            setSearch('')
            setSearchOpen(false)
          }}
          tabs={kitchenTabsWithCounts}
          trailing={
            <>
              {tab !== 'categories' ? (
                <HeaderIconButton
                  label="Szukaj"
                  onClick={() => setSearchOpen((current) => !current)}
                  pressed={searchOpen}
                  tone={searchOpen || search ? 'active' : 'plain'}
                >
                  <Search aria-hidden="true" className="size-5" />
                </HeaderIconButton>
              ) : null}
              <HeaderIconButton
                disabled={loading || Boolean(error)}
                label={newLabel}
                onClick={openNew}
                tone="primary"
              >
                <Plus aria-hidden="true" className="size-5" />
              </HeaderIconButton>
            </>
          }
        />
      </div>

      <div
        aria-labelledby={activeKitchenTab.tabId}
        className="page-fit-fill"
        id={activeKitchenTab.panelId}
        role="tabpanel"
        tabIndex={0}
      >
      {loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 text-sm text-ink-muted">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-pine" />
          Wczytywanie danych kuchni
        </div>
      ) : error ? (
        <div className="mt-8 flex flex-col items-start gap-3 rounded-sm bg-brick-tint px-4 py-3">
          <p className="text-sm text-brick-text">{error}</p>
          <Button onClick={() => void refetch()}>Spróbuj ponownie</Button>
        </div>
      ) : (
        <>
          {tab !== 'categories' ? (
            <div
              className={`relative mt-3 shrink-0 lg:mt-4 lg:max-w-xs ${searchOpen || search ? '' : 'max-lg:hidden'}`}
            >
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
              />
              <input
                aria-label="Szukaj"
                className={`${inputClass} pl-9`}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={tab === 'dishes' ? 'Szukaj dania lub kategorii' : 'Szukaj surowca'}
                value={search}
              />
            </div>
          ) : null}

          {tab === 'dishes' ? (
            dishes.length === 0 ? (
              <EmptyState
                action={
                  ingredients.length === 0 ? (
                    <Button onClick={() => setTab('ingredients')} variant="primary">
                      Przejdź do surowców
                    </Button>
                  ) : (
                    <Button onClick={() => setDishModal({ open: true, dish: null })} variant="primary">
                      Dodaj pierwsze danie
                    </Button>
                  )
                }
                description={
                  ingredients.length === 0
                    ? 'Zacznij od surowców z cenami: receptury policzą z nich koszt każdego dania.'
                    : 'Dodaj danie i ułóż recepturę ze składników. Koszt porcji policzy się sam.'
                }
                title="Brak dań"
              />
            ) : (
              <>
              <ul className={cardListClass}>
                {filteredDishes.map((dish) => {
                  const category = categoryById.get(dish.category_id)
                  const badge = dishBadge(dish)
                  const portionCost =
                    category?.default_portion_qty != null
                      ? foodCostUnit(dish.food_cost, dish.yield_qty, category.default_portion_qty)
                      : null
                  return (
                    <li className="min-w-0" key={dish.id}>
                      <button
                        className={`${cardClass} ${dish.is_active ? '' : 'opacity-60'}`}
                        onClick={() => setDishModal({ open: true, dish })}
                        type="button"
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate font-medium text-ink">{dish.name}</span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                            {portionCost != null ? formatPLN(portionCost) : formatPLN(dish.food_cost)}
                          </span>
                        </span>
                        <span className="flex items-center justify-between gap-3 text-xs text-ink-muted">
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span
                              aria-hidden="true"
                              className="size-2.5 shrink-0 rounded-[3px]"
                              style={{ backgroundColor: category?.color ?? 'var(--color-line)' }}
                            />
                            <span className="truncate">
                              {category?.name ?? 'Bez kategorii'}, uzysk {formatQty(dish.yield_qty, dish.unit)}
                              {dish.is_active ? '' : ', nieaktywne'}
                            </span>
                          </span>
                          <span className="shrink-0">
                            {portionCost != null ? 'za porcję' : 'za recepturę'}
                          </span>
                        </span>
                        {badge.tone === 'olive' ? null : (
                          <span>
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
              <div className="scroll-area mt-4 hidden rounded-md border border-line bg-surface lg:block">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <SortableTh label="Danie" onSort={toggleDishSort} sort={dishSort} sortKey="name" />
                      <SortableTh
                        label="Kategoria"
                        onSort={toggleDishSort}
                        sort={dishSort}
                        sortKey="category"
                      />
                      <SortableTh
                        label="Receptura"
                        onSort={toggleDishSort}
                        sort={dishSort}
                        sortKey="recipe"
                      />
                      <SortableTh
                        align="center"
                        defaultDir="desc"
                        label="Uzysk"
                        onSort={toggleDishSort}
                        sort={dishSort}
                        sortKey="yield"
                      />
                      <SortableTh
                        align="right"
                        defaultDir="desc"
                        label="Koszt receptury"
                        onSort={toggleDishSort}
                        sort={dishSort}
                        sortKey="cost"
                      />
                      <SortableTh
                        align="right"
                        defaultDir="desc"
                        label="Koszt domyślnej porcji"
                        onSort={toggleDishSort}
                        sort={dishSort}
                        sortKey="portion"
                      />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDishes.map((dish) => {
                      const category = categoryById.get(dish.category_id)
                      const badge = dishBadge(dish)
                      const portionCost =
                        category?.default_portion_qty != null
                          ? foodCostUnit(dish.food_cost, dish.yield_qty, category.default_portion_qty)
                          : null
                      return (
                        <tr
                          className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-pine-tint ${clickableRowFocus} ${
                            dish.is_active ? '' : 'opacity-60'
                          }`}
                          key={dish.id}
                          {...clickableRowProps(() => setDishModal({ open: true, dish }))}
                        >
                          <td className={`${tdClass} font-medium text-ink`}>
                            <RowOpenButton
                              label={`Otwórz danie ${dish.name}`}
                              onOpen={() => setDishModal({ open: true, dish })}
                            >
                              {dish.name}
                            </RowOpenButton>
                            {dish.is_active ? null : (
                              <span className="ml-2 text-xs text-ink-faint">nieaktywne</span>
                            )}
                          </td>
                          <td className={`${tdClass} text-ink-muted`}>
                            <span className="inline-flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="size-2.5 rounded-[3px]"
                                style={{ backgroundColor: category?.color ?? 'var(--color-line)' }}
                              />
                              {category?.name ?? '-'}
                            </span>
                          </td>
                          <td className={tdClass}>
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </td>
                          <td className={`${tdClass} text-center tabular-nums text-ink-muted`}>
                            {formatQty(dish.yield_qty, dish.unit)}
                          </td>
                          <td className={`${tdClass} text-right tabular-nums text-ink`}>
                            {formatPLN(dish.food_cost)}
                          </td>
                          <td className={`${tdClass} text-right tabular-nums text-ink`}>
                            {portionCost != null ? formatPLN(portionCost) : '-'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )
          ) : null}

          {tab === 'ingredients' ? (
            ingredients.length === 0 ? (
              <EmptyState
                action={
                  <Button
                    onClick={() => setIngredientModal({ open: true, ingredient: null })}
                    variant="primary"
                  >
                    Dodaj pierwszy surowiec
                  </Button>
                }
                description="Z cen surowców liczą się koszty receptur i wyceny ofert."
                title="Brak surowców"
              />
            ) : (
              <>
              <ul className={cardListClass}>
                {filteredIngredients.map((ingredient) => {
                  const usedIn = usedByIngredient.get(ingredient.id) ?? 0
                  return (
                    <li className="min-w-0" key={ingredient.id}>
                      <button
                        className={`${cardClass} ${ingredient.is_active ? '' : 'opacity-60'}`}
                        onClick={() => setIngredientModal({ open: true, ingredient })}
                        type="button"
                      >
                        <span className="flex items-baseline justify-between gap-3">
                          <span className="min-w-0 truncate font-medium text-ink">{ingredient.name}</span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                            {formatPLN(ingredient.price)}
                          </span>
                        </span>
                        <span className="flex items-baseline justify-between gap-3 text-xs text-ink-muted">
                          <span>
                            {usedIn > 0 ? `w recepturach: ${dishCountLabel(usedIn)}` : 'poza recepturami'}
                            {ingredient.is_active ? '' : ', nieaktywny'}
                          </span>
                          <span className="shrink-0">za {unitLabel(ingredient.unit)}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              <div className="scroll-area mt-4 hidden rounded-md border border-line bg-surface lg:block">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <SortableTh
                        label="Surowiec"
                        onSort={toggleIngredientSort}
                        sort={ingredientSort}
                        sortKey="name"
                      />
                      <SortableTh
                        label="Jednostka"
                        onSort={toggleIngredientSort}
                        sort={ingredientSort}
                        sortKey="unit"
                      />
                      <SortableTh
                        align="right"
                        defaultDir="desc"
                        label="Cena netto"
                        onSort={toggleIngredientSort}
                        sort={ingredientSort}
                        sortKey="price"
                      />
                      <SortableTh
                        align="center"
                        defaultDir="desc"
                        label="W recepturach"
                        onSort={toggleIngredientSort}
                        sort={ingredientSort}
                        sortKey="used"
                      />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIngredients.map((ingredient) => {
                      const usedIn = usedByIngredient.get(ingredient.id) ?? 0
                      return (
                        <tr
                          className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-pine-tint ${clickableRowFocus} ${
                            ingredient.is_active ? '' : 'opacity-60'
                          }`}
                          key={ingredient.id}
                          {...clickableRowProps(() => setIngredientModal({ open: true, ingredient }))}
                        >
                          <td className={`${tdClass} font-medium text-ink`}>
                            <RowOpenButton
                              label={`Otwórz surowiec ${ingredient.name}`}
                              onOpen={() => setIngredientModal({ open: true, ingredient })}
                            >
                              {ingredient.name}
                            </RowOpenButton>
                            {ingredient.is_active ? null : (
                              <span className="ml-2 text-xs text-ink-faint">nieaktywny</span>
                            )}
                          </td>
                          <td className={`${tdClass} text-ink-muted`}>{unitLabel(ingredient.unit)}</td>
                          <td className={`${tdClass} text-right tabular-nums text-ink`}>
                            {formatPLN(ingredient.price)}
                          </td>
                          <td className={`${tdClass} text-center tabular-nums text-ink-muted`}>
                            {usedIn > 0 ? dishCountLabel(usedIn) : '-'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )
          ) : null}

          {tab === 'categories' ? (
            <>
            <ul className={cardListClass}>
              {sortedCategories.map((category) => {
                const dishCount = dishes.filter((dish) => dish.category_id === category.id).length
                return (
                  <li className="min-w-0" key={category.id}>
                    <button
                      className={cardClass}
                      onClick={() => setCategoryModal({ open: true, category })}
                      type="button"
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="inline-flex min-w-0 items-center gap-2 font-medium text-ink">
                          <span
                            aria-hidden="true"
                            className="size-2.5 shrink-0 rounded-[3px]"
                            style={{ backgroundColor: category.color ?? 'var(--color-line)' }}
                          />
                          <span className="truncate">{category.name}</span>
                        </span>
                        <span className="shrink-0 text-sm tabular-nums text-ink-muted">
                          {dishCountLabel(dishCount)}
                        </span>
                      </span>
                      <span className="text-xs tabular-nums text-ink-muted">
                        {category.default_portion_qty != null
                          ? `domyślna porcja ${String(category.default_portion_qty).replace('.', ',')}`
                          : 'bez domyślnej porcji'}
                        , kolejność {category.sort_order}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="scroll-area mt-4 hidden rounded-md border border-line bg-surface lg:block">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <SortableTh
                      label="Kategoria"
                      onSort={toggleCategorySort}
                      sort={categorySort}
                      sortKey="name"
                    />
                    <SortableTh
                      align="center"
                      label="Domyślna porcja"
                      onSort={toggleCategorySort}
                      sort={categorySort}
                      sortKey="portion"
                    />
                    <SortableTh
                      align="center"
                      defaultDir="desc"
                      label="Dania"
                      onSort={toggleCategorySort}
                      sort={categorySort}
                      sortKey="count"
                    />
                    <SortableTh
                      align="center"
                      label="Kolejność"
                      onSort={toggleCategorySort}
                      sort={categorySort}
                      sortKey="order"
                    />
                  </tr>
                </thead>
                <tbody>
                  {sortedCategories.map((category) => (
                    <tr
                      className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-pine-tint ${clickableRowFocus}`}
                      key={category.id}
                      {...clickableRowProps(() => setCategoryModal({ open: true, category }))}
                    >
                      <td className={`${tdClass} font-medium text-ink`}>
                        <span className="inline-flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="size-2.5 rounded-[3px]"
                            style={{ backgroundColor: category.color ?? 'var(--color-line)' }}
                          />
                          <RowOpenButton
                            label={`Otwórz kategorię ${category.name}`}
                            onOpen={() => setCategoryModal({ open: true, category })}
                          >
                            {category.name}
                          </RowOpenButton>
                        </span>
                      </td>
                      <td className={`${tdClass} text-center tabular-nums text-ink-muted`}>
                        {category.default_portion_qty != null
                          ? String(category.default_portion_qty).replace('.', ',')
                          : '-'}
                      </td>
                      <td className={`${tdClass} text-center tabular-nums text-ink-muted`}>
                        {dishes.filter((dish) => dish.category_id === category.id).length}
                      </td>
                      <td className={`${tdClass} text-center tabular-nums text-ink-muted`}>
                        {category.sort_order}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : null}
        </>
      )}
      </div>

      {kitchenTabs
        .filter((definition) => definition.id !== tab)
        .map((definition) => (
          <div
            aria-labelledby={definition.tabId}
            hidden
            id={definition.panelId}
            key={definition.id}
            role="tabpanel"
          />
        ))}

      <DishModal
        categories={categories}
        dish={dishModal.dish}
        ingredients={ingredients}
        onClose={() => setDishModal((prev) => ({ ...prev, open: false }))}
        onSaved={() => void refetch()}
        open={dishModal.open}
      />
      <IngredientModal
        ingredient={ingredientModal.ingredient}
        onClose={() => setIngredientModal((prev) => ({ ...prev, open: false }))}
        onSaved={() => void refetch()}
        open={ingredientModal.open}
      />
      <CategoryModal
        category={categoryModal.category}
        onClose={() => setCategoryModal((prev) => ({ ...prev, open: false }))}
        onSaved={() => void refetch()}
        open={categoryModal.open}
      />
    </section>
  )
}
