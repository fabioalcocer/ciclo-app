import { Workspace } from "@/components/workspace";
import { listMemberships } from "@/lib/db";
import { todayKey } from "@/lib/dates";
import type { Membership } from "@/lib/memberships";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialToday = todayKey();
  let initialMemberships: Membership[] = [];
  let databaseUnavailable = false;
  try {
    initialMemberships = await listMemberships();
  } catch {
    console.error("No se pudo leer la base de datos de membresías.");
    databaseUnavailable = true;
  }
  return <Workspace initialToday={initialToday} initialMemberships={initialMemberships} databaseUnavailable={databaseUnavailable} />;
}
