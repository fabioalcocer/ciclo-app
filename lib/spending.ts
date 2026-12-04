import { addDays, addMonths } from "./dates";
import { canRecordPayment, eventsByDay, type Currency, type Membership } from "./memberships";

export const spendingCurrencies = ["USD", "BOB"] as const;
export type SpendingTotals = Record<(typeof spendingCurrencies)[number], number>;

export function spendingSummary(memberships: Membership[], today: string) {
  const spent: SpendingTotals = { USD: 0, BOB: 0 };
  const oneTime: SpendingTotals = { USD: 0, BOB: 0 };
  const forecast: SpendingTotals = { USD: 0, BOB: 0 };
  const nextMonth = addMonths(today.slice(0, 7) + "-01", 1);
  const lastDay = addDays(addMonths(nextMonth, 1), -1);
  let hasExcludedAmounts = false;

  function addAmount(totals: SpendingTotals, currency: Currency, amountCents: number | null) {
    if (currency === "EUR" || amountCents === null) {
      hasExcludedAmounts = true;
      return;
    }
    totals[currency] += amountCents;
  }

  for (const { payments } of memberships) {
    for (const payment of payments) {
      addAmount(spent, payment.currency, payment.amountCents);
      if (payment.cycle === "once") addAmount(oneTime, payment.currency, payment.amountCents);
    }
  }

  const schedule = eventsByDay(memberships, nextMonth, lastDay, today);
  for (const events of schedule.values()) {
    for (const { membership, kind, day } of events) {
      const unpaidStart = kind === "start"
        && canRecordPayment(membership, day)
        && !membership.payments.some((payment) => payment.dueOn === day);
      if (kind === "upcoming" || unpaidStart) addAmount(forecast, membership.currency, membership.amountCents);
    }
  }

  return { spent, oneTime, forecast, nextMonth, hasExcludedAmounts };
}
