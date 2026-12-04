import { addDays, addMonths, daysBetween, monthsBetween, toDate } from "./dates";

export const cycles = ["weekly", "monthly", "yearly", "once"] as const;
export type Cycle = (typeof cycles)[number];

export const currencies = ["BOB", "USD", "EUR"] as const;
export type Currency = (typeof currencies)[number];

export const cycleLabels: Record<Cycle, string> = {
  weekly: "Semanal",
  monthly: "Mensual",
  yearly: "Anual",
  once: "Pago único",
};

export const statusLabels = {
  paid: "Pagada",
  pending: "Pendiente",
  inactive: "Desactivada",
} as const;
export type Status = keyof typeof statusLabels;

export type Payment = {
  dueOn: string;
  paidOn: string;
  amountCents: number | null;
  currency: Currency;
  cycle: Cycle;
};

export type Membership = {
  id: string;
  name: string;
  startsOn: string;
  firstDueOn: string;
  cycle: Cycle;
  currency: Currency;
  amountCents: number | null;
  endsOn: string | null;
  payments: Payment[];
};

export type MembershipFields = Pick<
  Membership, "name" | "startsOn" | "firstDueOn" | "cycle" | "currency" | "amountCents"
>;

export type MembershipChange =
  | ({ action: "create"; initiallyPaid: boolean } & MembershipFields)
  | ({ action: "edit"; id: string } & MembershipFields)
  | { action: "pay" | "unpay"; id: string; dueOn: string }
  | { action: "deactivate"; id: string; endsOn: string }
  | { action: "reactivate"; id: string };

type EventKind = "start" | "paid" | "pending" | "upcoming" | "end";

export type MembershipEvent = {
  membership: Membership;
  day: string;
  kind: EventKind;
};

export const eventLabels: Record<EventKind, string> = {
  start: "Inicio",
  paid: "Pago registrado",
  pending: "Pago pendiente",
  upcoming: "Renovación",
  end: "Finalización",
};

export function suggestedDue(startsOn: string, cycle: Cycle) {
  if (cycle === "weekly") return addDays(startsOn, 7);
  return addMonths(startsOn, cycle === "yearly" ? 12 : 1);
}

export function endDate(membership: Membership) {
  if (membership.cycle !== "once") return membership.endsOn;
  return membership.endsOn && membership.endsOn < membership.firstDueOn
    ? membership.endsOn
    : membership.firstDueOn;
}

function renewalAt(membership: Membership, index: number) {
  const { startsOn, firstDueOn, cycle } = membership;
  if (cycle === "weekly") return addDays(firstDueOn, index * 7);

  const anchor = firstDueOn === suggestedDue(startsOn, cycle) ? startsOn : firstDueOn;
  return addMonths(firstDueOn, index * (cycle === "yearly" ? 12 : 1), toDate(anchor).getUTCDate());
}

function renewalIndex(membership: Membership, day: string) {
  const { firstDueOn, cycle } = membership;
  const distance = cycle === "weekly" ? daysBetween(firstDueOn, day) : monthsBetween(firstDueOn, day);
  const step = cycle === "weekly" ? 7 : cycle === "yearly" ? 12 : 1;
  return Math.max(0, Math.floor(distance / step));
}

export function canRecordPayment(membership: Membership, day: string) {
  const end = endDate(membership);
  if (end && day >= end) return false;
  if (day === membership.startsOn) return true;
  if (membership.cycle === "once" || day < membership.firstDueOn) return false;
  return renewalAt(membership, renewalIndex(membership, day)) === day;
}

export function nextUnpaid(membership: Membership) {
  const paidDates = new Set(membership.payments.map((payment) => payment.dueOn));
  if (!paidDates.has(membership.startsOn) && canRecordPayment(membership, membership.startsOn)) {
    return membership.startsOn;
  }
  if (membership.cycle === "once") return null;

  const end = endDate(membership);
  for (let index = 0; index <= paidDates.size; index++) {
    const day = renewalAt(membership, index);
    if (end && day >= end) return null;
    if (!paidDates.has(day)) return day;
  }
  return null;
}

export function membershipStatus(membership: Membership, today: string): Status {
  if (membership.endsOn || (membership.cycle === "once" && today >= membership.firstDueOn)) {
    return "inactive";
  }
  const due = nextUnpaid(membership);
  return due && due <= today ? "pending" : "paid";
}

export function eventsByDay(memberships: Membership[], first: string, last: string, today: string) {
  const days = new Map<string, MembershipEvent[]>();

  for (const membership of memberships) {
    const paidDates = new Set(membership.payments.map((payment) => payment.dueOn));
    const end = endDate(membership);
    const add = (day: string, kind: EventKind) => {
      if (day < first || day > last) return;
      const events = days.get(day) ?? [];
      events.push({ day, kind, membership });
      days.set(day, events);
    };

    add(membership.startsOn, "start");
    if (end) add(end, "end");

    if (membership.cycle !== "once" && membership.firstDueOn <= last) {
      for (let index = renewalIndex(membership, first); ; index++) {
        const day = renewalAt(membership, index);
        if (day > last || (end && day >= end)) break;
        add(day, paidDates.has(day) ? "paid" : day <= today ? "pending" : "upcoming");
      }
    }

    for (const payment of membership.payments) {
      if (end && payment.dueOn >= end && payment.dueOn !== membership.startsOn) {
        add(payment.dueOn, "paid");
      }
    }
  }

  for (const events of days.values()) {
    events.sort((a, b) => a.membership.name.localeCompare(b.membership.name, "es"));
  }
  return days;
}

export function formatMoney(amountCents: number, currency: Currency) {
  return new Intl.NumberFormat("es-BO", { style: "currency", currency }).format(amountCents / 100);
}
