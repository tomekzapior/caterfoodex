import { LogoMark } from '../Logo'
import { formatPLN } from '../../lib/calc'
import {
  formatNip,
  formatOfferDate,
  formatOfferQuantity,
  formatOfferTime,
  getOfferTotals,
  offerItemTotal,
  offerItemUnitPrice,
} from '../../lib/offer'
import type { OfferAmountMode } from '../../lib/offer'
import type { Client, OrderWithItems } from '../../lib/types'

interface OfferDocumentProps {
  client: Client | null
  order: OrderWithItems
  mode: OfferAmountMode
}

export function OfferDocument({ client, order, mode }: OfferDocumentProps) {
  const totals = getOfferTotals(order, mode)
  const kind = mode === 'gross' ? 'brutto' : 'netto'
  const eventTime = formatOfferTime(order.event_time)

  return (
    <article aria-labelledby="offer-title" className="offer-sheet">
      <header className="offer-heading">
        <div className="flex items-center gap-3 text-ink" aria-label="CaterFoodex">
          <LogoMark className="size-10 shrink-0" />
          <span className="font-display text-[1.625rem] leading-none">CaterFoodex</span>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-copper">
            Oferta cateringowa
          </p>
          <h1 className="mt-1 font-display text-2xl leading-tight text-ink" id="offer-title">
            {order.order_number}
          </h1>
        </div>
      </header>

      <div className="offer-heading-rule" />

      {order.status === 'cancelled' ? (
        <section aria-label="Status oferty" className="offer-cancelled" role="status">
          <p className="font-semibold uppercase tracking-[0.08em]">Oferta anulowana</p>
          <p className="mt-1 text-sm">
            Ten dokument ma charakter archiwalny i nie stanowi aktywnej oferty.
          </p>
        </section>
      ) : null}

      <div className="offer-details-grid">
        <section aria-labelledby="client-heading" className="offer-client-block">
          <h2 className="offer-section-label" id="client-heading">
            Dla klienta
          </h2>
          <address className="mt-3 not-italic">
            <p className="font-semibold text-ink">{order.client_name}</p>
            {client?.nip ? <p className="mt-1 text-sm">NIP {formatNip(client.nip)}</p> : null}
            {client?.address ? <p className="mt-1 max-w-[36ch] text-sm">{client.address}</p> : null}
            {client?.email ? <p className="mt-1 text-sm">{client.email}</p> : null}
            {client?.phone ? <p className="mt-1 text-sm">{client.phone}</p> : null}
          </address>
        </section>

        <section aria-labelledby="event-heading" className="offer-event-block">
          <h2 className="offer-section-label" id="event-heading">
            Termin wydarzenia
          </h2>
          <dl className="mt-3 grid gap-3">
            <div>
              <dt className="text-xs text-ink-muted">Data i godzina</dt>
              <dd className="mt-0.5 font-medium text-ink">
                {formatOfferDate(order.event_date)}
                {eventTime ? `, ${eventTime}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Liczba gości</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-ink">
                {order.guest_count ? formatOfferQuantity(order.guest_count) : 'Do ustalenia'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <section aria-labelledby="items-heading" className="offer-items-section">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg text-ink" id="items-heading">
            Menu i wycena
          </h2>
          <p className="text-xs text-ink-muted">
            {mode === 'gross' ? 'Kwoty brutto (VAT: menu 8%, dostawa 23%)' : 'Kwoty netto'}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="offer-items w-full border-collapse">
            <caption className="sr-only">Pozycje oferty {order.order_number}</caption>
            <thead>
              <tr>
                <th scope="col">Danie</th>
                <th className="text-right" scope="col">
                  Porcje
                </th>
                <th className="text-right" scope="col">
                  Cena za porcję
                </th>
                <th className="text-right" scope="col">
                  Wartość
                </th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={item.id}>
                  <th className="font-medium text-ink" scope="row">
                    {item.dish_name}
                  </th>
                  <td className="text-right tabular-nums" data-label="Porcje">
                    {formatOfferQuantity(item.quantity)}
                  </td>
                  <td
                    className="whitespace-nowrap text-right tabular-nums"
                    data-label="Cena za porcję"
                  >
                    {formatPLN(offerItemUnitPrice(item, mode))}
                  </td>
                  <td
                    className="whitespace-nowrap text-right font-medium tabular-nums text-ink"
                    data-label="Wartość"
                  >
                    {formatPLN(offerItemTotal(item, mode))}
                  </td>
                </tr>
              ))}
              {order.items.length === 0 ? (
                <tr>
                  <td className="offer-items-empty text-center text-ink-muted" colSpan={4}>
                    Oferta nie ma jeszcze pozycji.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="offer-footer">
        <p className="max-w-[42ch] text-sm text-ink-muted">
          Oferta obejmuje wymienione pozycje i liczby porcji.{' '}
          {mode === 'gross'
            ? 'Ceny brutto zawierają VAT: 8% na menu i 23% na dostawę.'
            : 'Wszystkie ceny są cenami netto.'}
        </p>

        <dl className="offer-summary tabular-nums">
          <div>
            <dt>Menu {kind}</dt>
            <dd>{formatPLN(totals.itemsTotal)}</dd>
          </div>
          {totals.delivery > 0 ? (
            <div>
              <dt>Dostawa {kind}</dt>
              <dd>{formatPLN(totals.delivery)}</dd>
            </div>
          ) : null}
          {mode === 'gross' ? (
            <>
              <div>
                <dt>Razem netto</dt>
                <dd>{formatPLN(totals.netTotal)}</dd>
              </div>
              <div>
                <dt>VAT</dt>
                <dd>{formatPLN(totals.vatAmount)}</dd>
              </div>
            </>
          ) : null}
          <div className="offer-summary-total">
            <dt>Razem {kind}</dt>
            <dd>{formatPLN(totals.total)}</dd>
          </div>
        </dl>
      </footer>

      {/* Widoczne także na wydruku: dokument pochodzi z demo i nie dotyczy prawdziwej firmy. */}
      <p className="offer-demo-note">
        Tomasz Zapiór, demo portfolio. Klient, ceny i dane kontaktowe w tej ofercie są wymyślone.
      </p>
    </article>
  )
}
