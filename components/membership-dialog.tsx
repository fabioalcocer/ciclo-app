import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CalendarDays, Check, ChevronDown, CirclePause, Pencil, RotateCcw, X } from "lucide-react";
import { addDays, dateLabel, dayLabel, isDateKey } from "@/lib/dates";
import {
  canRecordPayment, currencies, cycleLabels, cycles, endDate, formatMoney, nextUnpaid, suggestedDue,
  type Currency, type Cycle, type Membership, type MembershipChange, type MembershipFields, type Status,
} from "@/lib/memberships";
import { MembershipMark, StatusBadge } from "./membership-list";

type Submit = (change: MembershipChange, feedback: string) => void;

export function Dialog({
  title, error, busy, onClose, children,
}: {
  title: string; error: string; busy: boolean; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      aria-busy={busy}
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <div className="dialog-content">
        <div className="dialog-heading">
          <h2 id="dialog-title">{title}</h2>
          <button type="button" className="icon-button close-button" aria-label="Cerrar" disabled={busy} onClick={onClose}>
            <X size={21} aria-hidden />
          </button>
        </div>
        {error && <p className="error-message" role="alert">{error}</p>}
        {children}
      </div>
    </dialog>
  );
}

function SelectField({ children }: { children: ReactNode }) {
  return <span className="select-field">{children}<ChevronDown size={16} aria-hidden /></span>;
}

export function MembershipForm({
  date, membership, busy, onBack, onSubmit,
}: {
  date: string; membership?: Membership; busy: boolean; onBack: () => void; onSubmit: Submit;
}) {
  const [cycle, setCycle] = useState<Cycle>(membership?.cycle ?? "monthly");
  const [startsOn, setStartsOn] = useState(membership?.startsOn ?? date);
  const renewalDefault = isDateKey(startsOn) ? suggestedDue(startsOn, cycle) : "";
  const [customDue, setCustomDue] = useState(
    membership && membership.firstDueOn !== renewalDefault ? membership.firstDueOn : null,
  );
  const firstDueOn = customDue ?? renewalDefault;
  const scheduleLocked = membership?.payments.some((payment) => payment.dueOn !== membership.startsOn);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = String(data.get("amount") ?? "").trim();
    const fields: MembershipFields = {
      name: String(data.get("name") ?? ""),
      cycle,
      startsOn,
      firstDueOn,
      currency: data.get("currency") as Currency,
      amountCents: amount === "" ? null : Math.round(Number(amount.replace(",", ".")) * 100),
    };
    if (membership) {
      onSubmit({ action: "edit", id: membership.id, ...fields }, "Cambios guardados.");
    } else {
      onSubmit({ action: "create", initiallyPaid: data.get("initialState") === "paid", ...fields }, "Membresía agregada.");
    }
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label className="field">
          <span>Nombre de la membresía</span>
          <input name="name" required maxLength={80} defaultValue={membership?.name} placeholder="Ej. Spotify" />
        </label>
        <div className="form-row">
          <label className="field">
            <span>Frecuencia de pago</span>
            <SelectField>
              <select value={cycle} disabled={scheduleLocked} onChange={(event) => {
                setCycle(event.target.value as Cycle);
                setCustomDue(null);
              }}>
                {cycles.map((value) => <option key={value} value={value}>{cycleLabels[value]}</option>)}
              </select>
            </SelectField>
          </label>
          {!membership && (
            <label className="field">
              <span>Pago inicial</span>
              <SelectField>
                <select name="initialState" defaultValue="paid">
                  <option value="paid">Pagada</option>
                  <option value="pending">Pendiente de pago</option>
                </select>
              </SelectField>
            </label>
          )}
        </div>
        <div className="form-row">
          <label className="field">
            <span>Fecha de inicio</span>
            <input type="date" required min="1900-01-01" max="9998-12-30" value={startsOn} disabled={scheduleLocked}
              onChange={(event) => {
                setStartsOn(event.target.value);
                setCustomDue(null);
              }} />
          </label>
          <label className="field">
            <span>{cycle === "once" ? "Fecha de finalización" : "Primera renovación"}</span>
            <input type="date" required min={isDateKey(startsOn) ? addDays(startsOn, 1) : "1900-01-01"}
              max="9998-12-31" value={firstDueOn} disabled={scheduleLocked}
              onChange={(event) => setCustomDue(event.target.value)} />
          </label>
        </div>
        {scheduleLocked && <p className="field-hint">Las fechas y la frecuencia están vinculadas a renovaciones ya pagadas.</p>}
        <div className="form-row cost-row">
          <label className="field">
            <span>Costo <small>(opcional)</small></span>
            <input name="amount" inputMode="decimal" placeholder="0,00" pattern="[0-9]{1,7}([.,][0-9]{1,2})?"
              title="Hasta siete cifras enteras y dos decimales"
              defaultValue={membership?.amountCents == null ? "" : String(membership.amountCents / 100)} />
          </label>
          <label className="field">
            <span>Moneda</span>
            <SelectField>
              <select name="currency" defaultValue={membership?.currency ?? "BOB"}>
                {currencies.map((currency) => <option key={currency}>{currency}</option>)}
              </select>
            </SelectField>
          </label>
        </div>
        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={onBack}>Cancelar</button>
          <button className="button button-primary" type="submit">{busy ? "Guardando…" : "Guardar membresía"}</button>
        </div>
      </fieldset>
    </form>
  );
}

export function MembershipDetails({
  membership, status, day, busy, onEdit, onDeactivate, onSubmit,
}: {
  membership: Membership; status: Status; day?: string; busy: boolean;
  onEdit: () => void; onDeactivate: () => void; onSubmit: Submit;
}) {
  const due = nextUnpaid(membership);
  const end = endDate(membership);
  const selectedPayment = day ? membership.payments.find((payment) => payment.dueOn === day) : undefined;
  const chosenDay = day ?? due;
  const paymentDay = chosenDay && (selectedPayment || canRecordPayment(membership, chosenDay)) ? chosenDay : null;

  return (
    <>
      <div className="detail-identity">
        <MembershipMark name={membership.name} />
        <div><strong>{membership.name}</strong><span>{cycleLabels[membership.cycle]}</span></div>
        <StatusBadge status={status} />
      </div>
      <dl className="detail-facts">
        <div><dt>Fecha de inicio</dt><dd>{dateLabel(membership.startsOn)}</dd></div>
        <div><dt>Costo</dt><dd>{membership.amountCents === null ? "—" : formatMoney(membership.amountCents, membership.currency)}</dd></div>
        {status !== "inactive" && due && (
          <div><dt>Próximo pago</dt><dd>{dateLabel(due)}</dd></div>
        )}
        {end && <div><dt>Finalización</dt><dd>{dateLabel(end)}</dd></div>}
      </dl>
      {paymentDay && (
        <div className="payment-callout">
          <CalendarDays size={20} aria-hidden />
          <div><strong>{selectedPayment ? "Pago registrado" : "Registrar pago"}</strong><span>{dayLabel(paymentDay)}</span></div>
          {selectedPayment ? (
            <button type="button" className="button button-secondary" disabled={busy} onClick={() =>
              onSubmit({ action: "unpay", id: membership.id, dueOn: selectedPayment.dueOn }, "El pago volvió a quedar pendiente.")
            }>Marcar pendiente</button>
          ) : (
            <button type="button" className="button button-primary" disabled={busy} onClick={() =>
              onSubmit({ action: "pay", id: membership.id, dueOn: paymentDay }, "Pago registrado.")
            }><Check size={17} aria-hidden /> Marcar pagada</button>
          )}
        </div>
      )}
      <div className="payment-history">
        <h3>Historial de pagos</h3>
        {membership.payments.length ? (
          <ul>
            {[...membership.payments].reverse().map((payment) => (
              <li key={payment.dueOn}>
                <Check size={16} className="history-check" aria-hidden />
                <div>
                  <strong>{dateLabel(payment.dueOn)}</strong>
                  {payment.paidOn !== payment.dueOn && <span>Pagado el {dateLabel(payment.paidOn)}</span>}
                </div>
                <button type="button" className="button button-quiet" disabled={busy}
                  aria-label={`Revertir pago del ${dateLabel(payment.dueOn)}`}
                  onClick={() => onSubmit({ action: "unpay", id: membership.id, dueOn: payment.dueOn }, "El pago volvió a quedar pendiente.")}>
                  Revertir
                </button>
              </li>
            ))}
          </ul>
        ) : <p>Aún no hay pagos registrados.</p>}
      </div>
      <div className="dialog-actions detail-actions">
        {membership.endsOn ? (
          <button type="button" className="button button-quiet" disabled={busy}
            onClick={() => onSubmit({ action: "reactivate", id: membership.id }, "Membresía reactivada.")}>
            <RotateCcw size={17} aria-hidden /> Reactivar
          </button>
        ) : status !== "inactive" && (
          <button type="button" className="button button-quiet" disabled={busy} onClick={onDeactivate}>
            <CirclePause size={17} aria-hidden /> Desactivar
          </button>
        )}
        <button type="button" className="button button-secondary edit-button" disabled={busy} onClick={onEdit}>
          <Pencil size={16} aria-hidden /> Editar
        </button>
      </div>
    </>
  );
}

export function DeactivateForm({
  membership, today, busy, onBack, onSubmit,
}: {
  membership: Membership; today: string; busy: boolean; onBack: () => void; onSubmit: Submit;
}) {
  const due = nextUnpaid(membership);
  const normalEnd = endDate(membership);
  const proposedEnd = [today, membership.startsOn, due ?? normalEnd ?? today].sort().at(-1);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSubmit({ action: "deactivate", id: membership.id, endsOn: String(data.get("endsOn")) }, "Membresía desactivada.");
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <p className="dialog-description">
          {membership.name} figurará como desactivada. Sus renovaciones se detendrán a partir de la fecha indicada.
        </p>
        <label className="field">
          <span>Fecha de finalización</span>
          <input type="date" name="endsOn" required defaultValue={proposedEnd} min={membership.startsOn}
            max={normalEnd ?? "9998-12-31"} />
        </label>
        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={onBack}>Cancelar</button>
          <button className="button button-primary" type="submit">{busy ? "Guardando…" : "Desactivar membresía"}</button>
        </div>
      </fieldset>
    </form>
  );
}
