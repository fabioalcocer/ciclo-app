import { ChevronRight, Plus, Search, WalletCards, X } from "lucide-react";
import { dateLabel, shortDate } from "@/lib/dates";
import {
  cycleLabels, endDate, formatMoney, statusLabels, type Membership, type Status,
} from "@/lib/memberships";

export type MembershipRow = { membership: Membership; status: Status; due: string | null };
export type Filter = "all" | Status;

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status-badge status-${status}`}><i aria-hidden />{statusLabels[status]}</span>;
}

export function MembershipMark({ name }: { name: string }) {
  const initial = [...name][0].toLocaleUpperCase("es");
  const index = (initial.codePointAt(0) ?? 0) % 4;
  return <span className={`membership-mark mark-${index}`} aria-hidden>{initial}</span>;
}

type Props = {
  rows: MembershipRow[];
  filter: Filter;
  search: string;
  disabled: boolean;
  onFilter: (value: Filter) => void;
  onSearch: (value: string) => void;
  onOpen: (id: string) => void;
  onAdd: () => void;
};

const filters: { value: Filter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "paid", label: "Pagadas" },
  { value: "pending", label: "Pendientes" },
  { value: "inactive", label: "Desactivadas" },
];

function normalizeName(name: string) {
  return name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es");
}

export function MembershipList({ rows, filter, search, disabled, onFilter, onSearch, onOpen, onAdd }: Props) {
  const query = normalizeName(search.trim());
  const visible = rows.filter(({ membership, status }) =>
    (filter === "all" || status === filter) && normalizeName(membership.name).includes(query),
  );

  return (
    <section className="panel membership-list" aria-label="Lista de membresías">
      <div className="list-toolbar">
        <div className="segments list-filters" role="group" aria-label="Filtrar por estado">
          {filters.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => onFilter(value)}>
              {label}
            </button>
          ))}
        </div>
        <div className="search-field">
          <Search size={17} aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            aria-label="Buscar membresías"
            placeholder="Buscar membresías"
          />
          {search && (
            <button type="button" className="icon-button clear-search" aria-label="Limpiar búsqueda" onClick={() => onSearch("")}>
              <X size={15} aria-hidden />
            </button>
          )}
        </div>
      </div>
      {visible.length ? (
        <table className="memberships-table">
          <thead>
            <tr>
              <th scope="col">Membresía</th>
              <th scope="col">Estado</th>
              <th scope="col" className="desktop-column">Inicio</th>
              <th scope="col" className="desktop-column">Próximo pago o fin</th>
              <th scope="col" className="desktop-column">Costo</th>
              <th scope="col"><span className="sr-only">Detalle</span></th>
            </tr>
          </thead>
          <tbody>
            {visible.map(({ membership, status, due }) => {
              const next = status === "inactive" || membership.cycle === "once" ? endDate(membership) : due;
              return (
                <tr key={membership.id}>
                  <th scope="row">
                    <button className="membership-link" type="button" onClick={() => onOpen(membership.id)}>
                      <MembershipMark name={membership.name} />
                      <span>
                        <strong>{membership.name}</strong>
                        <small>{cycleLabels[membership.cycle]}</small>
                        {next && <small className="mobile-date">
                          {status === "inactive" || membership.cycle === "once" ? "Fin" : "Pago"} · {shortDate(next)}
                        </small>}
                      </span>
                    </button>
                  </th>
                  <td><StatusBadge status={status} /></td>
                  <td className="desktop-column">{dateLabel(membership.startsOn)}</td>
                  <td className="desktop-column">{next ? dateLabel(next) : "—"}</td>
                  <td className="desktop-column">
                    {membership.amountCents === null ? "—" : formatMoney(membership.amountCents, membership.currency)}
                  </td>
                  <td>
                    <button type="button" className="icon-button row-action" aria-label={`Ver ${membership.name}`} onClick={() => onOpen(membership.id)}>
                      <ChevronRight size={18} aria-hidden />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <div className="empty-list">
          <span className="empty-icon"><WalletCards size={24} strokeWidth={1.7} aria-hidden /></span>
          <h2>{rows.length ? "Sin resultados" : "Aún no tienes membresías"}</h2>
          {!rows.length && !disabled && (
            <>
              <p>Agrega una membresía para empezar a llevar el registro de sus pagos.</p>
              <button className="button button-primary" type="button" onClick={onAdd}>
                <Plus size={18} aria-hidden /> Nueva membresía
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
