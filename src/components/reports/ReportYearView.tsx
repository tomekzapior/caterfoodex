import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type {
  CategoryRevenue,
  MonthlyStatusPoint,
  RankedClient,
} from '../../lib/analytics'
import { fcLevel, formatPct0, formatPLN0 } from '../../lib/calc'
import {
  ChartCard,
  chartTooltipItemStyle,
  chartTooltipStyle,
  compactPLN,
  useRem,
} from './ChartCard'
import { HorizontalBars } from './HorizontalBars'

// Food cost ma własny, chłodny kolor, żeby nie mylił się z przychodem; ostrzeżenia zostają ciepłe.
const fcBarColor = {
  good: 'var(--color-slate)',
  ok: 'var(--color-amber-text)',
  high: 'var(--color-brick-text)',
}

// Kwoty w zestawieniu w pełnych tysiącach złotych, żeby 12 miesięcy zmieściło się w karcie.
const thousandsFormat = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 0 })
function thousands(value: number): string {
  return value > 0 ? thousandsFormat.format(value / 1000) : '-'
}

const fcTextColor = {
  good: 'var(--color-olive-text)',
  ok: 'var(--color-amber-text)',
  high: 'var(--color-brick-text)',
}

const thClass = 'px-3 py-1 text-xs leading-[0.875rem] font-medium uppercase tracking-[0.04em] text-ink-muted'
// Nagłówki miesięcy bez rozstrzelenia liter, żeby trzyliterowe skróty mieściły się w wąskich kolumnach.
const monthThClass =
  'py-1 text-right text-xs leading-[0.875rem] font-medium uppercase text-ink-muted'
const tdClass = 'px-3 py-1 text-sm leading-[1.125rem] tabular-nums'
// Telefon: pięć kolumn musi się zmieścić w 300 px, stąd wąskie odstępy.
const phoneThClass = 'px-1.5 py-1 text-xs font-medium uppercase text-ink-muted'
const phoneTdClass = 'px-1.5 py-1.5 text-sm tabular-nums'

export function ReportYearView({
  year,
  series,
  categories,
  clients,
  yearFoodCostPct,
  yearMarginPct,
}: {
  year: number
  series: MonthlyStatusPoint[]
  categories: CategoryRevenue[]
  clients: RankedClient[]
  // Roczne wskaźniki liczone z sum (koszty/przychody), nie ze średniej miesięcy.
  yearFoodCostPct: number
  yearMarginPct: number
}) {
  const rem = useRem()
  const axisFont = 0.75 * rem
  // Na wąskim wykresie (telefon, dwie kolumny) słupki są węższe niż napis „35%”.
  const [fcChartWidth, setFcChartWidth] = useState(0)
  const narrowBars = fcChartWidth > 0 && fcChartWidth < 26 * rem
  const barSize = 1.75 * rem
  const totals = series.reduce(
    (result, point) => ({
      done: result.done + point.doneRevenue,
      confirmed: result.confirmed + point.confirmedRevenue,
      orders: result.orders + point.orderCount,
    }),
    { done: 0, confirmed: 0, orders: 0 },
  )
  const totalRevenue = totals.done + totals.confirmed
  const activeMonths = series.filter((point) => point.orderCount > 0)
  const categoryTotal = categories.reduce((sum, entry) => sum + entry.revenue, 0)

  // Gwiazdka przy przychodzie: w kwocie są potwierdzone zamówienia przed realizacją (prognoza).
  const summaryRows: {
    label: string
    short: string
    unit: string
    tone?: boolean
    cell: (point: MonthlyStatusPoint) => string
    total: string
  }[] = [
    {
      label: 'Zamówienia',
      short: 'Zam.',
      unit: '',
      cell: (point) => String(point.orderCount),
      total: String(totals.orders),
    },
    {
      label: 'Przychód',
      short: 'Przychód',
      unit: '',
      cell: (point) =>
        thousands(point.doneRevenue + point.confirmedRevenue) +
        (point.confirmedRevenue > 0 ? '*' : ''),
      total: thousands(totalRevenue) + (totals.confirmed > 0 ? '*' : ''),
    },
    {
      // Znak procentu zostaje w kolumnie „Razem”, miesiące mają same liczby.
      label: 'Food cost',
      short: 'FC',
      unit: '%',
      tone: true,
      cell: (point) => String(Math.round(point.foodCostPct)),
      total: formatPct0(yearFoodCostPct),
    },
    {
      label: 'Marża',
      short: 'Marża',
      unit: '%',
      cell: (point) => String(Math.round(point.marginPct)),
      total: formatPct0(yearMarginPct),
    },
  ]

  return (
    <div className="mt-3 grid min-w-0 gap-3 @duo:grid-cols-2 @desk:min-h-0 @desk:flex-1 @desk:grid-cols-4 @desk:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
      <ChartCard
        className="@max-desk:order-1 @desk:col-span-2"
        description="Potwierdzone i zrealizowane zamówienia, netto z dostawą."
        title="Przychód w miesiącach"
      >
        <ResponsiveContainer height="100%" width="100%">
          <BarChart
            accessibilityLayer
            data={series}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
          >
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="label"
              fontSize={axisFont}
              interval={narrowBars ? 'preserveStartEnd' : 0}
              tickLine={false}
              tickMargin={6}
            />
            <YAxis
              axisLine={false}
              fontSize={axisFont}
              tickFormatter={compactPLN}
              tickLine={false}
              width={5.25 * rem}
            />
            <Tooltip
              contentStyle={chartTooltipStyle}
              cursor={{ fill: 'var(--color-sunken)' }}
              formatter={(value, name) => [
                formatPLN0(Number(value)),
                name === 'doneRevenue' ? 'Zrealizowane' : 'Potwierdzone',
              ]}
              isAnimationActive={false}
              itemStyle={chartTooltipItemStyle}
            />
            <Legend
              formatter={(value) =>
                value === 'doneRevenue' ? 'Zrealizowane' : 'Potwierdzone (prognoza)'
              }
              iconSize={0.55 * rem}
              iconType="circle"
              wrapperStyle={{ fontSize: axisFont, paddingTop: 2 }}
            />
            <Bar
              dataKey="doneRevenue"
              fill="var(--color-pine)"
              maxBarSize={barSize}
              stackId="revenue"
            />
            <Bar
              dataKey="confirmedRevenue"
              fill="var(--color-pine-soft)"
              maxBarSize={barSize}
              radius={[3, 3, 0, 0]}
              stackId="revenue"
            />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        className="@max-desk:order-3"
        description="Przychód z menu według kategorii."
        title="Kategorie menu"
      >
        {categories.length ? (
          <div className="flex h-full items-center-safe gap-3">
            <div className="h-full max-h-44 w-[44%] shrink-0 self-center">
              <ResponsiveContainer height="100%" width="100%">
                <PieChart accessibilityLayer>
                  <Pie
                    cx="50%"
                    cy="50%"
                    data={categories}
                    dataKey="revenue"
                    innerRadius="56%"
                    nameKey="name"
                    outerRadius="94%"
                    paddingAngle={2}
                    stroke="var(--color-surface)"
                    strokeWidth={2}
                  >
                    {categories.map((entry) => (
                      <Cell fill={entry.color ?? 'var(--color-ink-faint)'} key={entry.categoryId} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    formatter={(value, name) => [formatPLN0(Number(value)), String(name)]}
                    isAnimationActive={false}
                    itemStyle={chartTooltipItemStyle}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="min-w-0 grow">
              {categories.map((entry) => (
                <li className="flex items-center gap-2 py-0.5 text-xs" key={entry.categoryId}>
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: entry.color ?? 'var(--color-ink-faint)' }}
                  />
                  <span className="min-w-0 grow truncate text-ink">{entry.name}</span>
                  <span className="shrink-0 tabular-nums text-ink-muted">
                    {formatPct0(categoryTotal > 0 ? (entry.revenue / categoryTotal) * 100 : 0)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex h-full items-center justify-center text-sm text-ink-muted">
            Brak pozycji w tym roku.
          </p>
        )}
      </ChartCard>

      <ChartCard
        className="@max-desk:order-4"
        description="Przychód netto w wybranym roku."
        kind="list"
        title="Klienci według przychodu"
      >
        <HorizontalBars
          emptyCopy="Brak klientów z przychodem w tym okresie."
          rows={clients.map((client) => ({
            key: client.clientId,
            name: client.clientName,
            value: client.revenue,
            sub: `${client.orderCount} zam.`,
          }))}
        />
      </ChartCard>

      <ChartCard
        className="@max-desk:order-2 @desk:col-span-2"
        description="Do 35% dobry, 35-45% do obserwacji, powyżej 45% wysoki."
        title="Food cost w miesiącach"
      >
        <ResponsiveContainer height="100%" onResize={(width) => setFcChartWidth(width)} width="100%">
          <BarChart
            accessibilityLayer
            data={series}
            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
          >
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="label"
              fontSize={axisFont}
              interval={narrowBars ? 'preserveStartEnd' : 0}
              tickLine={false}
              tickMargin={6}
            />
            <YAxis
              axisLine={false}
              domain={[0, 50]}
              ticks={[0, 10, 20, 30, 40, 50]}
              fontSize={axisFont}
              tickFormatter={(value) => `${value}%`}
              tickLine={false}
              width={2.6 * rem}
            />
            <Tooltip
              contentStyle={chartTooltipStyle}
              cursor={{ fill: 'var(--color-sunken)' }}
              formatter={(value) => [formatPct0(Number(value)), 'Food cost']}
              isAnimationActive={false}
              itemStyle={chartTooltipItemStyle}
            />
            <ReferenceLine stroke="var(--color-ink-faint)" strokeDasharray="4 4" y={35} />
            <Bar dataKey="foodCostPct" maxBarSize={barSize} radius={[3, 3, 0, 0]}>
              <LabelList
                dataKey="foodCostPct"
                fill="var(--color-on-pine)"
                fontSize={0.625 * rem}
                fontWeight={500}
                formatter={(value: unknown) =>
                  Number(value) > 0 ? `${Math.round(Number(value))}${narrowBars ? '' : '%'}` : ''
                }
                offset={0.375 * rem}
                position="insideTop"
              />
              {series.map((point) => (
                <Cell
                  fill={point.orderCount > 0 ? fcBarColor[fcLevel(point.foodCostPct)] : 'var(--color-sunken)'}
                  key={point.key}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        bodyClassName=""
        className="@max-desk:order-5 @duo:col-span-2"
        description={
          `Rok ${year}, potwierdzone i zrealizowane zamówienia. Przychód w tys. zł netto.` +
          (totals.confirmed > 0
            ? ` * w tym prognoza z potwierdzonych: ${thousands(totals.confirmed)} tys. zł.`
            : '')
        }
        kind="table"
        title="Zestawienie miesięczne"
      >
        {activeMonths.length === 0 ? (
          <p className="flex h-full items-center justify-center text-sm text-ink-muted">
            Brak miesięcy z wynikami w tym roku.
          </p>
        ) : (
          <>
            {/* Szeroki obszar: miesiące w kolumnach, jak na wykresach obok. */}
            <table className="hidden h-full w-full table-fixed border-collapse @duo:table">
              <thead>
                <tr>
                  <th className={`${thClass} w-[5.75rem] pl-4 text-left`}>
                    <span className="sr-only">Wskaźnik</span>
                  </th>
                  {series.map((point) => (
                    <th className={`${monthThClass} px-0.5`} key={point.key}>
                      {point.label}
                    </th>
                  ))}
                  <th className={`${monthThClass} w-[3.75rem] bg-sunken pr-4`}>Razem</th>
                </tr>
              </thead>
              <tbody>
                {summaryRows.map((row) => (
                  <tr className="border-b border-line last:border-b-0" key={row.label}>
                    <th
                      className={`${tdClass} whitespace-nowrap pl-4 text-left font-medium text-ink`}
                      scope="row"
                    >
                      {row.label}
                    </th>
                    {series.map((point) => (
                      <td
                        className={`${tdClass} px-0.5 text-right text-[0.8125rem] text-ink-muted`}
                        key={point.key}
                        style={
                          row.tone && point.orderCount > 0
                            ? { color: fcTextColor[fcLevel(point.foodCostPct)] }
                            : undefined
                        }
                      >
                        {point.orderCount > 0 ? row.cell(point) : '-'}
                      </td>
                    ))}
                    <td className={`${tdClass} bg-sunken pr-4 text-right font-medium text-ink`}>
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Telefon: miesiące w wierszach. */}
            <table className="w-full border-collapse @duo:hidden">
              <thead>
                <tr>
                  <th className={`${phoneThClass} pl-4 text-left`}>Miesiąc</th>
                  {summaryRows.map((row) => (
                    <th className={`${phoneThClass} text-right last:pr-4`} key={row.label}>
                      {row.short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeMonths.map((point) => (
                  <tr className="border-b border-line" key={point.key}>
                    <th className={`${phoneTdClass} pl-4 text-left font-medium text-ink`} scope="row">
                      {point.label}
                    </th>
                    {summaryRows.map((row) => (
                      <td
                        className={`${phoneTdClass} text-right text-ink-muted last:pr-4`}
                        key={row.label}
                        style={
                          row.tone ? { color: fcTextColor[fcLevel(point.foodCostPct)] } : undefined
                        }
                      >
                        {row.cell(point)}
                        {row.unit}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="bg-sunken">
                  <th className={`${phoneTdClass} pl-4 text-left font-medium text-ink`} scope="row">
                    Razem
                  </th>
                  {summaryRows.map((row) => (
                    <td
                      className={`${phoneTdClass} text-right font-medium text-ink last:pr-4`}
                      key={row.label}
                    >
                      {row.total}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </>
        )}
      </ChartCard>
    </div>
  )
}
