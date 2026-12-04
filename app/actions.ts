"use server";

import { z } from "zod";
import { MembershipError, saveMembership } from "@/lib/db";
import { isDateKey } from "@/lib/dates";
import { currencies, cycles, type Membership } from "@/lib/memberships";

const dateKey = z.string().refine(isDateKey, "Ingresa una fecha válida.");
const id = z.uuid();
const fields = {
  name: z.string().trim().min(1, "Escribe un nombre.").max(80),
  startsOn: dateKey,
  firstDueOn: dateKey,
  cycle: z.enum(cycles),
  currency: z.enum(currencies),
  amountCents: z.number().int().min(0).max(999999999).nullable(),
};

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), initiallyPaid: z.boolean(), ...fields }),
  z.object({ action: z.literal("edit"), id, ...fields }),
  z.object({ action: z.literal("pay"), id, dueOn: dateKey }),
  z.object({ action: z.literal("unpay"), id, dueOn: dateKey }),
  z.object({ action: z.literal("deactivate"), id, endsOn: dateKey }),
  z.object({ action: z.literal("reactivate"), id }),
]).refine(
  (change) => !("firstDueOn" in change) || change.firstDueOn > change.startsOn,
  "La renovación o finalización debe ser posterior al inicio.",
);

export async function changeMembership(input: unknown): Promise<{ membership: Membership } | { error: string }> {
  const data = schema.safeParse(input);
  if (!data.success) return { error: "Revisa el formulario. " + data.error.issues[0].message };

  try {
    return { membership: await saveMembership(data.data) };
  } catch (error) {
    if (error instanceof MembershipError) return { error: error.message };
    console.error("No se pudo guardar el cambio en Turso.");
    return { error: "No se pudo guardar el cambio. Intenta de nuevo." };
  }
}
