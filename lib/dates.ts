const timeZone = "America/La_Paz";
const dayInMilliseconds = 86_400_000;
const localDate = new Intl.DateTimeFormat("en-CA", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayKey() {
  return localDate.format();
}

export function toDate(day: string) {
  return new Date(day + "T00:00:00Z");
}

function toKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function isDateKey(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < "1900-01-01" || day > "9998-12-31") {
    return false;
  }

  const date = toDate(day);
  return Number.isFinite(date.valueOf()) && toKey(date) === day;
}

export function addDays(day: string, amount: number) {
  return toKey(new Date(toDate(day).valueOf() + amount * dayInMilliseconds));
}

export function daysBetween(first: string, last: string) {
  return (toDate(last).valueOf() - toDate(first).valueOf()) / dayInMilliseconds;
}

export function addMonths(day: string, amount: number, targetDay = toDate(day).getUTCDate()) {
  const date = toDate(day);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount + 1, 0);
  date.setUTCDate(Math.min(date.getUTCDate(), targetDay));
  return toKey(date);
}

export function monthsBetween(first: string, last: string) {
  const from = toDate(first);
  const to = toDate(last);
  return (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
}

export function startOfWeek(day: string) {
  return addDays(day, -((toDate(day).getUTCDay() + 6) % 7));
}

export function calendarDays(day: string, view: "month" | "week") {
  const first = view === "month" ? day.slice(0, 7) + "-01" : day;
  const start = startOfWeek(first);
  const end = view === "month" ? addDays(startOfWeek(addDays(addMonths(first, 1), -1)), 6) : addDays(start, 6);
  return Array.from({ length: daysBetween(start, end) + 1 }, (_, index) => addDays(start, index));
}

const monthYear = new Intl.DateTimeFormat("es-BO", { month: "long", year: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("es-BO", {
  weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
});
const shortDay = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("es-BO", { weekday: "long", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("es-BO", { month: "long", timeZone: "UTC" });

export function monthLabel(day: string) {
  return monthYear.format(toDate(day));
}

export function dayLabel(day: string) {
  return longDay.format(toDate(day));
}

export function weekdayLabel(day: string) {
  return weekday.format(toDate(day));
}

export function monthName(day: string) {
  return month.format(toDate(day));
}

export function shortDate(day: string) {
  return shortDay.format(toDate(day));
}

export function dateLabel(day: string) {
  return fullDate.format(toDate(day));
}

export function weekLabel(first: string, last: string) {
  return fullDate.formatRange(toDate(first), toDate(last));
}
