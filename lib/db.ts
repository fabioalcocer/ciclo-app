import "server-only";
import { createClient, type Client, type Row, type Transaction } from "@libsql/client";
import { todayKey } from "./dates";
import { canRecordPayment, type Currency, type Cycle, type Membership, type MembershipChange } from "./memberships";

let connection: Promise<Client> | undefined;

async function initializeSchema(client: Client) {
  const transaction = await client.transaction("write");
  try {
    await transaction.batch([
      `CREATE TABLE IF NOT EXISTS membership_tracking_memberships (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        starts_on TEXT NOT NULL,
        first_due_on TEXT NOT NULL CHECK (first_due_on > starts_on),
        cycle TEXT NOT NULL CHECK (cycle IN ('weekly', 'monthly', 'yearly', 'once')),
        currency TEXT NOT NULL CHECK (currency IN ('BOB', 'USD', 'EUR')),
        amount_cents INTEGER CHECK (amount_cents >= 0),
        ends_on TEXT
      )`,
      `CREATE TABLE IF NOT EXISTS membership_tracking_payments (
        membership_id TEXT NOT NULL REFERENCES membership_tracking_memberships(id),
        due_on TEXT NOT NULL,
        paid_on TEXT NOT NULL,
        amount_cents INTEGER CHECK (amount_cents >= 0),
        currency TEXT CHECK (currency IN ('BOB', 'USD', 'EUR')),
        cycle TEXT CHECK (cycle IN ('weekly', 'monthly', 'yearly', 'once')),
        PRIMARY KEY (membership_id, due_on)
      )`,
    ]);

    const columns = await transaction.execute("PRAGMA table_info(membership_tracking_payments)");
    if (!columns.rows.some((column) => column.name === "currency")) {
      await transaction.batch([
        "ALTER TABLE membership_tracking_payments ADD COLUMN amount_cents INTEGER CHECK (amount_cents >= 0)",
        "ALTER TABLE membership_tracking_payments ADD COLUMN currency TEXT CHECK (currency IN ('BOB', 'USD', 'EUR'))",
        "ALTER TABLE membership_tracking_payments ADD COLUMN cycle TEXT CHECK (cycle IN ('weekly', 'monthly', 'yearly', 'once'))",
        `UPDATE membership_tracking_payments AS p
          SET (amount_cents, currency, cycle) = (
            SELECT m.amount_cents, m.currency, m.cycle
            FROM membership_tracking_memberships m WHERE m.id = p.membership_id
          )`,
      ]);
    }
    await transaction.commit();
  } finally {
    transaction.close();
  }
}

async function initialize() {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) throw new Error("Falta configurar TURSO_DATABASE_URL");
  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

  try {
    await initializeSchema(client);
    return client;
  } catch (error) {
    client.close();
    throw error;
  }
}

function database() {
  connection ??= initialize().catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

function fromRow(row: Row): Membership {
  return {
    id: String(row.id),
    name: String(row.name),
    startsOn: String(row.starts_on),
    firstDueOn: String(row.first_due_on),
    cycle: row.cycle as Cycle,
    currency: row.currency as Currency,
    amountCents: row.amount_cents === null ? null : Number(row.amount_cents),
    endsOn: row.ends_on === null ? null : String(row.ends_on),
    payments: [],
  };
}

async function readMemberships(db: Client | Transaction, id?: string) {
  const result = await db.execute({
    sql: `SELECT m.*, p.due_on, p.paid_on, p.amount_cents AS payment_amount_cents,
        p.currency AS payment_currency, p.cycle AS payment_cycle
      FROM membership_tracking_memberships m
      LEFT JOIN membership_tracking_payments p ON p.membership_id = m.id
      ${id ? "WHERE m.id = ?" : ""}
      ORDER BY p.due_on`,
    args: id ? [id] : [],
  });
  const memberships = new Map<string, Membership>();
  for (const row of result.rows) {
    const id = String(row.id);
    const membership = memberships.get(id) ?? fromRow(row);
    if (row.due_on !== null) {
      membership.payments.push({
        dueOn: String(row.due_on),
        paidOn: String(row.paid_on),
        amountCents: row.payment_currency === null
          ? membership.amountCents
          : row.payment_amount_cents === null ? null : Number(row.payment_amount_cents),
        currency: (row.payment_currency ?? membership.currency) as Currency,
        cycle: (row.payment_cycle ?? membership.cycle) as Cycle,
      });
    }
    memberships.set(id, membership);
  }
  return [...memberships.values()];
}

export async function listMemberships() {
  return readMemberships(await database());
}

export class MembershipError extends Error {}

async function recordPayment(
  db: Transaction,
  membership: Pick<Membership, "id" | "amountCents" | "currency" | "cycle">,
  dueOn: string,
  paidOn: string,
) {
  await db.execute({
    sql: `INSERT INTO membership_tracking_payments (membership_id, due_on, paid_on, amount_cents, currency, cycle)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (membership_id, due_on) DO NOTHING`,
    args: [membership.id, dueOn, paidOn, membership.amountCents, membership.currency, membership.cycle],
  });
}

async function createMembership(db: Transaction, change: Extract<MembershipChange, { action: "create" }>) {
  const id = crypto.randomUUID();
  await db.execute({
    sql: `INSERT INTO membership_tracking_memberships
      (id, name, starts_on, first_due_on, cycle, currency, amount_cents) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [id, change.name, change.startsOn, change.firstDueOn, change.cycle, change.currency, change.amountCents],
  });
  if (change.initiallyPaid) await recordPayment(db, { ...change, id }, change.startsOn, change.startsOn);
  return id;
}

async function updateMembership(db: Transaction, change: Exclude<MembershipChange, { action: "create" }>) {
  const { id } = change;
  const [membership] = await readMemberships(db, id);
  if (!membership) throw new MembershipError("No se encontró la membresía.");

  switch (change.action) {
    case "edit": {
      const scheduleChanged = membership.startsOn !== change.startsOn
        || membership.firstDueOn !== change.firstDueOn || membership.cycle !== change.cycle;
      if (scheduleChanged && membership.payments.some((payment) => payment.dueOn !== membership.startsOn)) {
        throw new MembershipError("El calendario ya tiene renovaciones pagadas. Revierte esos pagos para cambiar las fechas o la frecuencia.");
      }
      if (membership.endsOn && change.startsOn > membership.endsOn) {
        throw new MembershipError("El inicio debe ser anterior a la finalización.");
      }

      await db.execute({
        sql: `UPDATE membership_tracking_memberships
          SET name = ?, starts_on = ?, first_due_on = ?, cycle = ?, currency = ?, amount_cents = ?
          WHERE id = ?`,
        args: [change.name, change.startsOn, change.firstDueOn, change.cycle, change.currency, change.amountCents, id],
      });
      if (membership.startsOn !== change.startsOn) {
        await db.execute({
          sql: `UPDATE membership_tracking_payments SET due_on = ?,
            paid_on = CASE WHEN paid_on = ? THEN ? ELSE paid_on END
            WHERE membership_id = ? AND due_on = ?`,
          args: [change.startsOn, membership.startsOn, change.startsOn, id, membership.startsOn],
        });
      }
      break;
    }
    case "pay":
      if (!canRecordPayment(membership, change.dueOn)) {
        throw new MembershipError("La fecha ya no corresponde a un pago de esta membresía.");
      }
      await recordPayment(db, membership, change.dueOn, todayKey());
      break;
    case "unpay":
      await db.execute({
        sql: "DELETE FROM membership_tracking_payments WHERE membership_id = ? AND due_on = ?",
        args: [id, change.dueOn],
      });
      break;
    case "deactivate":
      if (change.endsOn < membership.startsOn
        || (membership.cycle === "once" && change.endsOn > membership.firstDueOn)) {
        throw new MembershipError("Elige una fecha de finalización dentro del periodo de la membresía.");
      }
      await db.execute({
        sql: "UPDATE membership_tracking_memberships SET ends_on = ? WHERE id = ?",
        args: [change.endsOn, id],
      });
      break;
    case "reactivate":
      await db.execute({
        sql: "UPDATE membership_tracking_memberships SET ends_on = NULL WHERE id = ?",
        args: [id],
      });
      break;
  }
  return id;
}

export async function saveMembership(change: MembershipChange) {
  const db = await database();
  const transaction = await db.transaction("write");
  try {
    const id = change.action === "create"
      ? await createMembership(transaction, change)
      : await updateMembership(transaction, change);
    const [saved] = await readMemberships(transaction, id);
    await transaction.commit();
    return saved;
  } finally {
    transaction.close();
  }
}
