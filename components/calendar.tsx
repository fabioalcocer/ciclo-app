import {
  CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, CircleAlert, Plus, Repeat2,
} from "lucide-react";
import { addDays, addMonths, calendarDays, dayLabel, monthLabel, weekLabel } from "@/lib/dates";
import { eventLabels, type MembershipEvent } from "@/lib/memberships";

export type CalendarView = "month" | "week";
const weekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const eventIcons = {
  start: CalendarPlus,
  paid: Check,
  pending: CircleAlert,
  upcoming: Repeat2,
  end: CalendarDays,
};

export function EventLabel({ event }: { event: MembershipEvent }) {
  const Icon = eventIcons[event.kind];
  return (
    <>
      <Icon size={14} aria-hidden />
      <span className="event-name">{event.membership.name}</span>
    </>
  );
}

type Props = {
  view: CalendarView;
  anchor: string;
  today: string;
  selected: string;
  events: Map<string, MembershipEvent[]>;
  disabled: boolean;
  onNavigate: (date: string) => void;
  onViewChange: (view: CalendarView) => void;
  onSelect: (date: string) => void;
  onAdd: (date: string) => void;
  onEvent: (event: MembershipEvent) => void;
};

export function Calendar({
  view, anchor, today, selected, events, disabled, onNavigate, onViewChange, onSelect, onAdd, onEvent,
}: Props) {
  const days = calendarDays(anchor, view);
  const title = view === "month" ? monthLabel(anchor) : weekLabel(days[0], days[6]);
  const move = (direction: number) => onNavigate(
    view === "month" ? addMonths(anchor, direction) : addDays(anchor, 7 * direction),
  );

  return (
    <section className="panel calendar" aria-label="Calendario de membresías">
      <div className="calendar-toolbar">
        <h2 className="calendar-title" aria-live="polite">{title}</h2>
        <div className="calendar-controls">
          <button type="button" className="button button-secondary today-button" onClick={() => onNavigate(today)}>Hoy</button>
          <div className="navigation" role="group" aria-label="Navegar por el calendario">
            <button type="button" className="icon-button" aria-label="Periodo anterior" onClick={() => move(-1)}>
              <ChevronLeft size={18} aria-hidden />
            </button>
            <button type="button" className="icon-button" aria-label="Periodo siguiente" onClick={() => move(1)}>
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
          <div className="segments" role="group" aria-label="Vista del calendario">
            <button type="button" aria-pressed={view === "month"} onClick={() => onViewChange("month")}>Mes</button>
            <button type="button" aria-pressed={view === "week"} onClick={() => onViewChange("week")}>Semana</button>
          </div>
        </div>
      </div>
      <div className="weekdays" aria-hidden="true">
        {weekdays.map((day) => <span key={day}>{day}</span>)}
      </div>
      <div className={view === "week" ? "calendar-grid calendar-week" : "calendar-grid"}>
        {days.map((day) => {
          const inMonth = day.slice(0, 7) === anchor.slice(0, 7) || view === "week";
          const items = events.get(day) ?? [];
          const shown = view === "month" ? items.slice(0, 2) : items;
          return (
            <div
              key={day}
              className={`calendar-cell${inMonth ? "" : " muted-cell"}${day === selected ? " selected-cell" : ""}`}
            >
              <button
                type="button"
                className="cell-add"
                disabled={disabled}
                onClick={() => onAdd(day)}
                aria-label={`Crear membresía para el ${dayLabel(day)}`}
              />
              <div className="cell-header">
                <button
                  type="button"
                  className={day === today ? "day-number today-number" : "day-number"}
                  aria-current={day === today ? "date" : undefined}
                  aria-pressed={day === selected}
                  aria-label={dayLabel(day)}
                  onClick={() => onSelect(day)}
                >
                  {Number(day.slice(-2))}
                </button>
                {!disabled && <Plus size={15} className="cell-plus" aria-hidden />}
              </div>
              <div className="cell-events">
                {shown.map((event) => (
                  <button
                    type="button"
                    key={event.membership.id + event.kind}
                    className={`calendar-event event-${event.kind}`}
                    title={`${event.membership.name} · ${eventLabels[event.kind]}`}
                    aria-label={`${event.membership.name}, ${eventLabels[event.kind]}`}
                    onClick={() => onEvent(event)}
                  >
                    <EventLabel event={event} />
                  </button>
                ))}
                {items.length > shown.length && (
                  <button type="button" className="more-events" onClick={() => onSelect(day)}>
                    +{items.length - shown.length}<span> más</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="calendar-legend" aria-label="Leyenda del calendario">
        {Object.entries(eventLabels).map(([kind, label]) => (
          <span key={kind}><i className={`legend-dot event-${kind}`} aria-hidden />{label}</span>
        ))}
      </div>
    </section>
  );
}
