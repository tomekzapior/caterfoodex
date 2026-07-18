import { LoaderCircle, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { EmptyState } from '../components/EmptyState'
import { inputClass } from '../components/Field'
import { PageHeader } from '../components/PageHeader'
import {
  SortableTh,
  clickableRowFocus,
  clickableRowProps,
  compareValues,
  useSort,
} from '../components/SortableTh'
import { Tabs } from '../components/Tabs'
import type { TabDefinition } from '../components/Tabs'
import { CategoryModal } from '../components/kitchen/CategoryModal'
import { DishModal } from '../components/kitchen/DishModal'
import { IngredientModal } from '../components/kitchen/IngredientModal'
import { useKitchenData } from '../components/kitchen/useKitchenData'
import { foodCostUnit, formatPLN, formatQty, recipeStatus, unitLabel } from '../lib/calc'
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

const tdClass = 'px-4 py-3 text-sm'

export function KitchenPage() {
  const { categories, ingredients, dishes, loading, error, refetch } = useKitchenData()
  const [tab, setTab] = useState<TabId>('dishes')
  const [search, setSearch] = useState('')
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
    const matching = dishes.filter((dish) => dish.name.toLowerCase().includes(query))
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
  }, [categoryById, dishSort, dishes, query])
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
    <section aria-labelledby="page-title">
      <PageHeader
        actions={
          <Button onClick={openNew} variant="primary">
            <Plus aria-hidden="true" className="size-4" />
            {newLabel}
          </Button>
        }
        description="Surowce z cenami, receptury i dania w jednym miejscu. Stąd liczy się każda wycena."
        title="Kuchnia"
      />

      <div className="mt-6">
        <Tabs
          active={tab}
          ariaLabel="Sekcje kuchni"
          onChange={(next) => {
            setTab(next)
            setSearch('')
          }}
          tabs={kitchenTabsWithCounts}
        />
      </div>

      <div
        aria-labelledby={activeKitchenTab.tabId}
        id={activeKitchenTab.panelId}
        role="tabpanel"
        tabIndex={0}
      >
      {loading ? (
        <div className="mt-10 flex items-center justify-center gap-3 text-sm text-ink-muted">
          <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-copper" />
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
            <div className="relative mt-5 max-w-xs">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-faint"
              />
              <input
                aria-label="Szukaj"
                className={`${inputClass} pl-9`}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={tab === 'dishes' ? 'Szukaj dania' : 'Szukaj surowca'}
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
              <div className="mt-5 overflow-x-auto rounded-md border border-line bg-surface">
                <table className="w-full min-w-[760px] border-collapse">
                  <thead>
                    <tr className="border-b border-line">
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
                        align="right"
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
                        label="Koszt porcji dom."
                        onSort={toggleDishSort}
                        sort={dishSort}
                        sortKey="portion"
                      />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDishes.map((dish) => {
                      const category = categoryById.get(dish.category_id)
                      const status = recipeStatus(dish.recipe)
                      const badge = recipeBadge[status]
                      const portionCost =
                        category?.default_portion_qty != null
                          ? foodCostUnit(dish.food_cost, dish.yield_qty, category.default_portion_qty)
                          : null
                      return (
                        <tr
                          className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-copper-tint ${clickableRowFocus} ${
                            dish.is_active ? '' : 'opacity-60'
                          }`}
                          key={dish.id}
                          {...clickableRowProps(() => setDishModal({ open: true, dish }))}
                        >
                          <td className={`${tdClass} font-medium text-ink`}>
                            {dish.name}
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
                          <td className={`${tdClass} text-right tabular-nums text-ink-muted`}>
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
              <div className="mt-5 overflow-x-auto rounded-md border border-line bg-surface">
                <table className="w-full min-w-[560px] border-collapse">
                  <thead>
                    <tr className="border-b border-line">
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
                        align="right"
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
                          className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-copper-tint ${clickableRowFocus} ${
                            ingredient.is_active ? '' : 'opacity-60'
                          }`}
                          key={ingredient.id}
                          {...clickableRowProps(() => setIngredientModal({ open: true, ingredient }))}
                        >
                          <td className={`${tdClass} font-medium text-ink`}>
                            {ingredient.name}
                            {ingredient.is_active ? null : (
                              <span className="ml-2 text-xs text-ink-faint">nieaktywny</span>
                            )}
                          </td>
                          <td className={`${tdClass} text-ink-muted`}>{unitLabel(ingredient.unit)}</td>
                          <td className={`${tdClass} text-right tabular-nums text-ink`}>
                            {formatPLN(ingredient.price)}
                          </td>
                          <td className={`${tdClass} text-right tabular-nums text-ink-muted`}>
                            {usedIn > 0 ? `${usedIn} dań` : '-'}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : null}

          {tab === 'categories' ? (
            <div className="mt-5 overflow-x-auto rounded-md border border-line bg-surface">
              <table className="w-full min-w-[480px] border-collapse">
                <thead>
                  <tr className="border-b border-line">
                    <SortableTh
                      label="Kategoria"
                      onSort={toggleCategorySort}
                      sort={categorySort}
                      sortKey="name"
                    />
                    <SortableTh
                      align="right"
                      label="Domyślna porcja"
                      onSort={toggleCategorySort}
                      sort={categorySort}
                      sortKey="portion"
                    />
                    <SortableTh
                      align="right"
                      defaultDir="desc"
                      label="Dań"
                      onSort={toggleCategorySort}
                      sort={categorySort}
                      sortKey="count"
                    />
                    <SortableTh
                      align="right"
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
                      className={`h-11 cursor-pointer border-b border-line transition-colors duration-150 last:border-b-0 hover:bg-copper-tint ${clickableRowFocus}`}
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
                          {category.name}
                        </span>
                      </td>
                      <td className={`${tdClass} text-right tabular-nums text-ink-muted`}>
                        {category.default_portion_qty != null
                          ? String(category.default_portion_qty).replace('.', ',')
                          : '-'}
                      </td>
                      <td className={`${tdClass} text-right tabular-nums text-ink-muted`}>
                        {dishes.filter((dish) => dish.category_id === category.id).length}
                      </td>
                      <td className={`${tdClass} text-right tabular-nums text-ink-muted`}>
                        {category.sort_order}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
