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
import { ChartCard, chartTooltipStyle, compactPLN } from './ChartCard'
import { HorizontalBars } from './HorizontalBars'

const fcBarColor = {
  good: 'var(--color-olive-text)',
  ok: 'var(--color-amber-text)',
  high: 'var(--color-brick-text)',
}

const monthNameFormat = new Intl.DateTimeFormat('pl-PL', { month: 'long' })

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

  return (
    <div className="mt-6 grid min-w-0 gap-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-[2fr_1fr]">
        <ChartCard
          description={`Zrealizowane i potwierdzone, netto z dostawą. Łącznie ${formatPLN0(totalRevenue)}.`}
          title="Przychód miesięczny"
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
                fontSize={13}
                tickLine={false}
                tickMargin={8}
              />
              <YAxis
                axisLine={false}
                fontSize={13}
                tickFormatter={compactPLN}
                tickLine={false}
                width={62}
              />
              <Tooltip
                contentStyle={chartTooltipStyle}
                cursor={{ fill: 'var(--color-copper-tint)' }}
                formatter={(value, name) => [
                  formatPLN0(Number(value)),
                  name === 'doneRevenue' ? 'Zrealizowane' : 'Potwierdzone',
                ]}
              />
              <Legend
                formatter={(value) =>
                  value === 'doneRevenue' ? 'Zrealizowane' : 'Potwierdzone (prognoza)'
                }
                iconSize={9}
                iconType="circle"
                wrapperStyle={{ fontSize: 12, paddingTop: 6 }}
              />
              <Bar
                dataKey="doneRevenue"
                fill="var(--color-copper)"
                maxBarSize={34}
                stackId="revenue"
              />
              <Bar
                dataKey="confirmedRevenue"
                fill="oklch(0.78 0.07 50)"
                maxBarSize={34}
                radius={[4, 4, 0, 0]}
                stackId="revenue"
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          description="Podział przychodu między kategorie menu."
          title="Rozkład przychodu"
        >
          {categories.length ? (
            <ResponsiveContainer height="100%" width="100%">
              <PieChart accessibilityLayer>
                <Pie
                  cx="50%"
                  cy="46%"
                  data={categories}
                  dataKey="revenue"
                  innerRadius="52%"
                  nameKey="name"
                  outerRadius="78%"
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
                />
                <Legend iconSize={9} iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="flex h-full items-center justify-center text-sm text-ink-muted">
              Brak pozycji w tym roku.
            </p>
          )}
        </ChartCard>
      </div>

      <ChartCard
        bodyClassName="mt-5 h-56 min-w-0"
        description={`Progi: do 35% dobry, 35-45% ok, powyżej 45% wysoki. Średnio w roku: ${formatPct0(yearFoodCostPct)}.`}
        title="Food cost % miesięcznie"
      >
        <ResponsiveContainer height="100%" width="100%">
          <BarChart
            accessibilityLayer
            data={series}
            margin={{ top: 18, right: 4, bottom: 0, left: 0 }}
          >
            <CartesianGrid stroke="var(--color-line)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="label"
              fontSize={13}
              tickLine={false}
              tickMargin={8}
            />
            <YAxis
              axisLine={false}
              domain={[0, 50]}
              fontSize={13}
              tickFormatter={(value) => `${value}%`}
              tickLine={false}
              width={44}
            />
            <Tooltip
              contentStyle={chartTooltipStyle}
              cursor={{ fill: 'var(--color-copper-tint)' }}
              formatter={(value) => [formatPct0(Number(value)), 'Food cost']}
            />
            <ReferenceLine
              stroke="var(--color-ink-faint)"
              strokeDasharray="4 4"
              y={35}
            />
            <Bar dataKey="foodCostPct" maxBarSize={34} radius={[4, 4, 0, 0]}>
              <LabelList
                dataKey="foodCostPct"
                fill="var(--color-ink-muted)"
                fontSize={11}
                formatter={(value: unknown) =>
                  Number(value) > 0 ? `${Math.round(Number(value))}%` : ''
                }
                position="top"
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

      <div className="grid min-w-0 gap-4 lg:grid-cols-[1fr_2fr]">
        <ChartCard description="Przychód netto w wybranym roku." title="Top klienci">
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
          bodyClassName="mt-4 -mx-4 sm:-mx-5 overflow-x-auto"
          description={`Miesiące ${year} z potwierdzonymi i zrealizowanymi zamówieniami.`}
          title="Zestawienie miesięczne"
        >
          <table className="w-full min-w-[520px] border-collapse">
            <thead>
              <tr className="border-b border-line">
                <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-[0.04em] text-ink-muted sm:px-5">
                  Miesiąc
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                  Zamówienia
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                  Przychód
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                  Food cost
                </th>
                <th className="px-3 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted">
                  Marża
                </th>
                <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-[0.04em] text-ink-muted sm:px-5">
                  Prognoza
                </th>
              </tr>
            </thead>
            <tbody>
              {activeMonths.map((point) => (
                <tr className="h-10 border-b border-line last:border-b-0" key={point.key}>
                  <td className="px-4 py-2 text-sm font-medium capitalize text-ink sm:px-5">
                    {monthNameFormat.format(new Date(year, point.month, 1))}
                  </td>
                  <td className="px-3 py-2 text-right text-sm tabular-nums text-ink-muted">
                    {point.orderCount}
                  </td>
                  <td className="px-3 py-2 text-right text-sm tabular-nums text-ink">
                    {formatPLN0(point.doneRevenue + point.confirmedRevenue)}
                  </td>
                  <td
                    className="px-3 py-2 text-right text-sm tabular-nums"
                    style={{ color: fcBarColor[fcLevel(point.foodCostPct)] }}
                  >
                    {formatPct0(point.foodCostPct)}
                  </td>
                  <td className="px-3 py-2 text-right text-sm tabular-nums text-ink-muted">
                    {formatPct0(point.marginPct)}
                  </td>
                  <td className="px-4 py-2 text-right text-sm tabular-nums text-ink-muted sm:px-5">
                    {point.confirmedRevenue > 0 ? formatPLN0(point.confirmedRevenue) : '-'}
                  </td>
                </tr>
              ))}
              {activeMonths.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-sm text-ink-muted sm:px-5" colSpan={6}>
                    Brak miesięcy z wynikami w tym roku.
                  </td>
                </tr>
              ) : null}
            </tbody>
            {activeMonths.length > 0 ? (
              <tfoot>
                <tr className="border-t-2 border-line bg-sunken">
                  <td className="px-4 py-2.5 text-sm font-medium text-ink sm:px-5">Razem</td>
                  <td className="px-3 py-2.5 text-right text-sm font-medium tabular-nums text-ink">
                    {totals.orders}
                  </td>
                  <td className="px-3 py-2.5 text-right text-sm font-medium tabular-nums text-ink">
                    {formatPLN0(totalRevenue)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-sm font-medium tabular-nums text-ink">
                    {formatPct0(yearFoodCostPct)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-sm font-medium tabular-nums text-ink">
                    {formatPct0(yearMarginPct)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-sm font-medium tabular-nums text-ink sm:px-5">
                    {totals.confirmed > 0 ? formatPLN0(totals.confirmed) : '-'}
                  </td>
                </tr>
              </tfoot>
            ) : null}
          </table>
        </ChartCard>
      </div>
    </div>
  )
}
