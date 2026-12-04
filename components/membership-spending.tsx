import { CalendarClock, Receipt, Wallet } from "lucide-react";
import { monthLabel } from "@/lib/dates";
import type { Membership } from "@/lib/memberships";
import { spendingCurrencies, spendingSummary } from "@/lib/spending";

const money = new Intl.NumberFormat("es-BO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function MembershipSpending({ memberships, today }: { memberships: Membership[]; today: string }) {
  const { spent, oneTime, forecast, nextMonth, hasExcludedAmounts } = spendingSummary(memberships, today);
  const cards = [
    { title: "Total gastado", caption: "Historial de pagos", totals: spent, Icon: Wallet, tone: "summary-green" },
    { title: "Pagos únicos", caption: "Incluidos en el total gastado", totals: oneTime, Icon: Receipt, tone: "spending-icon-once" },
    { title: "Previsto para el próximo mes", caption: monthLabel(nextMonth), totals: forecast, Icon: CalendarClock, tone: "summary-blue" },
  ];

  return (
    <section className="spending-summary" aria-label="Resumen de gastos">
      <div className="spending-grid">
        {cards.map(({ title, caption, totals, Icon, tone }) => (
          <article key={title} className="panel spending-card" aria-label={title}>
            <div className="spending-heading">
              <span className={`summary-icon ${tone}`}><Icon size={20} strokeWidth={1.8} aria-hidden /></span>
              <div><h2>{title}</h2><p>{caption}</p></div>
            </div>
            <dl className="spending-amounts">
              {spendingCurrencies.map((currency) => (
                <div key={currency}>
                  <dt>{currency}</dt>
                  <dd>{money.format(totals[currency] / 100)}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
      {hasExcludedAmounts && <p className="spending-note">Totales calculados con los importes disponibles en USD y BOB.</p>}
    </section>
  );
}
