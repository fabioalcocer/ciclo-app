"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays, CalendarPlus, Check, CircleAlert, Clock3, List, Plus, Repeat2, WalletCards, X,
} from "lucide-react";
import { changeMembership } from "@/app/actions";
import { calendarDays, monthName, shortDate, todayKey, weekdayLabel } from "@/lib/dates";
import {
  eventLabels, eventsByDay, formatMoney, membershipStatus, nextUnpaid,
  type Membership, type MembershipChange, type MembershipEvent,
} from "@/lib/memberships";
import { Calendar, type CalendarView } from "./calendar";
import { DeactivateForm, Dialog, MembershipDetails, MembershipForm } from "./membership-dialog";
import { MembershipList, MembershipMark, type Filter, type MembershipRow } from "./membership-list";
import { MembershipSpending } from "./membership-spending";

type Screen = "calendar" | "list";
type Modal =
  | { kind: "create"; day: string }
  | { kind: "detail" | "edit" | "deactivate"; id: string; day?: string };

function Summary({ rows, today }: { rows: MembershipRow[]; today: string }) {
  const active = rows.filter((row) => row.status !== "inactive");
  const pending = rows.filter((row) => row.status === "pending");
  const next = active.find((row) => row.due && row.due >= today);

  return (
    <div className="summary">
      <div className="summary-item">
        <span className="summary-icon summary-green"><WalletCards size={20} strokeWidth={1.8} aria-hidden /></span>
        <div><p>Membresías activas</p><strong>{active.length}</strong></div>
      </div>
      <div className="summary-item">
        <span className="summary-icon summary-amber"><Clock3 size={20} strokeWidth={1.8} aria-hidden /></span>
        <div><p>Pendientes de pago</p><strong>{pending.length}</strong></div>
      </div>
      <div className="summary-item">
        <span className="summary-icon summary-blue"><Repeat2 size={20} strokeWidth={1.8} aria-hidden /></span>
        <div>
          <p>Próximo pago</p>
          {next?.due ? (
            <div className="next-summary"><strong>{shortDate(next.due)}</strong><span>{next.membership.name}</span></div>
          ) : <strong className="summary-empty">Sin programar</strong>}
        </div>
      </div>
    </div>
  );
}

function Agenda({
  selected, events, rows, today, disabled, onAdd, onEvent, onOpen, onList,
}: {
  selected: string;
  events: MembershipEvent[];
  rows: MembershipRow[];
  today: string;
  disabled: boolean;
  onAdd: () => void;
  onEvent: (event: MembershipEvent) => void;
  onOpen: (id: string, day: string) => void;
  onList: () => void;
}) {
  const open = rows.filter((row) => row.status !== "inactive" && row.due);
  return (
    <aside className="panel agenda" aria-label="Agenda de pagos">
      <div className="agenda-heading"><h2>Agenda</h2><CalendarDays size={20} strokeWidth={1.8} aria-hidden /></div>
      <div className="agenda-day">
        <div className="agenda-date">
          <span className="agenda-day-number">{Number(selected.slice(-2))}</span>
          <div>
            <span className="agenda-day-label">{weekdayLabel(selected)}</span>
            <strong>{monthName(selected)}</strong>
          </div>
          {selected === today && <span className="agenda-today">Hoy</span>}
        </div>
        {events.length ? (
          <ul className="agenda-events">
            {events.map((event) => (
              <li key={event.membership.id + event.kind}>
                <button type="button" className="agenda-entry" onClick={() => onEvent(event)}>
                  <MembershipMark name={event.membership.name} />
                  <span className="agenda-entry-main">
                    <strong>{event.membership.name}</strong>
                    <small className={`event-label event-${event.kind}`}>{eventLabels[event.kind]}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="quiet-copy">Sin eventos este día.</p>}
        <button className="button button-outline agenda-add" type="button" disabled={disabled} onClick={onAdd}>
          <Plus size={17} aria-hidden /> Agregar en este día
        </button>
      </div>
      <div className="agenda-upcoming">
        <h3>Pagos por registrar</h3>
        {open.length ? (
          <ul className="agenda-events">
            {open.slice(0, 4).map(({ membership, due }) => due && (
              <li key={membership.id}>
                <button type="button" className="agenda-entry" onClick={() => onOpen(membership.id, due)}>
                  <MembershipMark name={membership.name} />
                  <span className="agenda-entry-main">
                    <strong>{membership.name}</strong>
                    <small className={due < today ? "overdue" : undefined}>
                      {shortDate(due)}{due < today ? " · Vencido" : ""}
                    </small>
                  </span>
                  {membership.amountCents !== null && <span className="agenda-amount">{formatMoney(membership.amountCents, membership.currency)}</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="agenda-empty">
            <span className="empty-icon"><CalendarPlus size={21} strokeWidth={1.7} aria-hidden /></span>
            <p>No hay pagos por registrar.</p>
          </div>
        )}
        {open.length > 4 && <button type="button" className="button button-quiet all-link" onClick={onList}>Ver membresías</button>}
      </div>
    </aside>
  );
}

export function Workspace({
  initialMemberships, initialToday, databaseUnavailable = false,
}: {
  initialMemberships: Membership[]; initialToday: string; databaseUnavailable?: boolean;
}) {
  const router = useRouter();
  const [today, setToday] = useState(initialToday);
  const [screen, setScreen] = useState<Screen>("calendar");
  const [view, setView] = useState<CalendarView>("month");
  const [anchor, setAnchor] = useState(initialToday);
  const [selected, setSelected] = useState(initialToday);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [updated, setUpdated] = useState<Record<string, Membership>>({});
  const [modal, setModal] = useState<Modal | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, startTransition] = useTransition();
  const [refreshing, startRefresh] = useTransition();

  useEffect(() => {
    const timer = window.setInterval(() => setToday(todayKey()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const memberships = useMemo(() =>
    [...initialMemberships.filter(({ id }) => !Object.hasOwn(updated, id)), ...Object.values(updated)],
    [initialMemberships, updated],
  );
  const rows = useMemo(() =>
    memberships.map((membership) => ({
      membership,
      status: membershipStatus(membership, today),
      due: nextUnpaid(membership),
    })).sort((a, b) =>
      Number(a.status === "inactive") - Number(b.status === "inactive")
      || (a.due ?? "9999").localeCompare(b.due ?? "9999")
      || a.membership.name.localeCompare(b.membership.name, "es"),
    ),
    [memberships, today],
  );
  const days = calendarDays(anchor, view);
  const first = days[0];
  const last = days[days.length - 1];
  const events = useMemo(() => eventsByDay(memberships, first, last, today), [memberships, first, last, today]);
  const modalRow = modal && modal.kind !== "create" ? rows.find(({ membership }) => membership.id === modal.id) : undefined;

  function navigate(day: string) {
    setAnchor(day);
    setSelected(day);
  }

  function open(nextModal: Modal | null) {
    setError("");
    setModal(nextModal);
  }

  function openEvent(event: MembershipEvent) {
    open({ kind: "detail", id: event.membership.id, day: event.day });
  }

  function save(change: MembershipChange, feedback: string) {
    setError("");
    startTransition(async () => {
      try {
        const result = await changeMembership(change);
        if ("error" in result) {
          setError(result.error);
          return;
        }
        const { membership } = result;
        setUpdated((previous) => ({ ...previous, [membership.id]: membership }));
        if (change.action === "create") {
          navigate(membership.startsOn);
          setFilter("all");
          setSearch("");
          setModal(null);
        } else if (change.action === "edit" || change.action === "deactivate") {
          setModal({ kind: "detail", id: membership.id });
        }
        setNotice(feedback);
      } catch {
        setError("Se interrumpió la conexión. Intenta de nuevo.");
      }
    });
  }

  const modalTitles = {
    create: "Nueva membresía",
    detail: "Detalle de membresía",
    edit: "Editar membresía",
    deactivate: "Desactivar membresía",
  };

  return (
    <div className="workspace">
      <aside className="rail">
        <button className="brand" type="button" onClick={() => setScreen("calendar")} aria-label="Ciclo, ir al calendario">
          <span className="brand-mark"><Repeat2 size={24} strokeWidth={2.25} aria-hidden /></span>
          <span>ciclo<span className="brand-period">.</span></span>
        </button>
        <nav className="rail-nav" aria-label="Navegación principal">
          <button type="button" aria-current={screen === "calendar" ? "page" : undefined} onClick={() => setScreen("calendar")}>
            <CalendarDays size={19} strokeWidth={1.8} aria-hidden /> Calendario
          </button>
          <button type="button" aria-current={screen === "list" ? "page" : undefined} onClick={() => setScreen("list")}>
            <List size={20} strokeWidth={1.9} aria-hidden /> Membresías
          </button>
        </nav>
      </aside>
      <main className="main">
        <div className="main-inner">
          <header className="page-heading">
            <div>
              <h1>{screen === "calendar" ? "Calendario" : "Membresías"}</h1>
              <p>{screen === "calendar" ? "Tus fechas de inicio, pagos y renovaciones." : "Consulta tus membresías y el estado de sus pagos."}</p>
            </div>
            <button type="button" className="button button-primary new-button" disabled={databaseUnavailable}
              onClick={() => open({ kind: "create", day: screen === "calendar" ? selected : today })}>
              <Plus size={20} strokeWidth={2.2} aria-hidden /> Nueva membresía
            </button>
          </header>
          {databaseUnavailable && (
            <div className="database-error" role="alert">
              <CircleAlert size={21} aria-hidden />
              <p>No se pudo conectar a Turso. Revisa la configuración de la base de datos.</p>
              <button type="button" className="button button-secondary" disabled={refreshing} onClick={() => startRefresh(() => router.refresh())}>
                {refreshing ? "Conectando…" : "Reintentar"}
              </button>
            </div>
          )}
          {!databaseUnavailable && <Summary rows={rows} today={today} />}
          {screen === "calendar" ? (
            <div className="calendar-layout">
              <Calendar
                view={view} anchor={anchor} today={today} selected={selected} events={events} disabled={databaseUnavailable}
                onNavigate={navigate}
                onViewChange={(value) => { setAnchor(selected); setView(value); }}
                onSelect={setSelected}
                onAdd={(day) => open({ kind: "create", day })}
                onEvent={openEvent}
              />
              <Agenda
                selected={selected} events={events.get(selected) ?? []} rows={rows} today={today} disabled={databaseUnavailable}
                onAdd={() => open({ kind: "create", day: selected })}
                onEvent={openEvent}
                onOpen={(id, day) => open({ kind: "detail", id, day })}
                onList={() => setScreen("list")}
              />
            </div>
          ) : (
            <>
              <MembershipList
                rows={rows} filter={filter} search={search} disabled={databaseUnavailable}
                onFilter={setFilter} onSearch={setSearch} onOpen={(id) => open({ kind: "detail", id })}
                onAdd={() => open({ kind: "create", day: today })}
              />
              {!databaseUnavailable && <MembershipSpending memberships={memberships} today={today} />}
            </>
          )}
        </div>
      </main>

      {modal && (
        <Dialog title={modalTitles[modal.kind]} error={error} busy={busy} onClose={() => open(null)}>
          {modal.kind === "create" ? (
            <MembershipForm key="create" date={modal.day} busy={busy} onBack={() => open(null)} onSubmit={save} />
          ) : modalRow && (
            modal.kind === "edit" ? (
              <MembershipForm key={modal.id} date={today} membership={modalRow.membership} busy={busy}
                onBack={() => open({ ...modal, kind: "detail" })} onSubmit={save} />
            ) : modal.kind === "deactivate" ? (
              <DeactivateForm membership={modalRow.membership} today={today} busy={busy}
                onBack={() => open({ ...modal, kind: "detail" })} onSubmit={save} />
            ) : (
              <MembershipDetails membership={modalRow.membership} status={modalRow.status} day={modal.day} busy={busy}
                onEdit={() => open({ ...modal, kind: "edit" })}
                onDeactivate={() => open({ ...modal, kind: "deactivate" })}
                onSubmit={save} />
            )
          )}
        </Dialog>
      )}
      <div className="notice-region" role="status">
        {notice && (
          <div className="notice">
            <Check size={18} aria-hidden /> {notice}
            <button type="button" className="icon-button" aria-label="Cerrar aviso" onClick={() => setNotice("")}><X size={16} aria-hidden /></button>
          </div>
        )}
      </div>
    </div>
  );
}
