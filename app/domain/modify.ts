import type { DayMode } from "./day-card.ts";
import { DAY_NAMES } from "./home.ts";
import { dayOf } from "./week.ts";

/** Un choix de la feuille « Modifier » d'une carte du jour. */
export type ModifyChoice =
  | { id: "effort"; label: string }
  | { id: "move"; label: string; to: string }
  | { id: "change"; label: string }
  | { id: "drop"; label: string }
  | { id: "restore"; label: string }
  | { id: "undeclare"; label: string };

/** Geste « retirer », selon le jour ; l'état de la carte le dit avec `DROP_LABEL`. */
const DROP_ACTION: Record<DayMode, string> = {
  today: "Pas aujourd'hui",
  past: "Pas faite",
  future: "Autre jour",
};

/** États de la carte où « Modifier » a un sens. */
export type ModifiableState = "planned" | "stopped" | "dropped" | "moved" | "done";

const nextDay = (date: string): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

/** « Reporter à demain » si le premier jour libre est le lendemain d'aujourd'hui, sinon son nom. */
export function moveLabel(to: string, today: string): string {
  return to === nextDay(today)
    ? "Reporter à demain"
    : `Reporter à ${DAY_NAMES[dayOf(to)].toLowerCase()}`;
}

/**
 * Choix de « Modifier » selon l'état de la carte, dans l'ordre : corriger ce qui est noté d'une activité
 * faite (`effort`) ou remettre l'élément, reporter (séance ou activité, à demain `tomorrow` puis au premier
 * jour libre `moveTo`, jamais au passé), changer de séance, puis retirer.
 * - prévue : reporter, changer, retirer ;
 * - arrêtée : comme prévue, le reste de la séance peut encore changer ;
 * - retirée : remettre, reporter, changer ; décalée : remettre ;
 * - faite : reporter la séance qu'une activité a remplacée (`moveTo`), défaire un « Fait »
 *   déclaré (`undoable`) ; séance faite au lecteur : rien.
 */
export function modifyChoices(a: {
  state: ModifiableState;
  mode: DayMode;
  today: string;
  /** Un élément du jour est visé (il peut se reporter ou se retirer). */
  target: boolean;
  moveTo?: string;
  /** Lendemain d'aujourd'hui, même s'il porte déjà une séance : « Reporter à demain » en premier. */
  tomorrow?: string;
  undoable?: boolean;
  /** Activité faite : sa durée se corrige, avec la distance pour un footing. */
  effort?: "duration" | "distance";
}): ModifyChoice[] {
  const out: ModifyChoice[] = [];
  if (a.state === "done" && a.effort)
    out.push({ id: "effort", label: a.effort === "distance" ? "Durée et distance" : "Durée" });
  if (a.state === "dropped" || a.state === "moved")
    out.push({
      id: "restore",
      label: a.mode === "today" ? "Remettre aujourd'hui" : "Remettre ce jour-là",
    });
  if (a.state !== "moved" && a.target && a.mode !== "past") {
    for (const to of new Set([a.tomorrow, a.moveTo]))
      if (to !== undefined) out.push({ id: "move", label: moveLabel(to, a.today), to });
  }
  if (a.state === "planned" || a.state === "stopped" || a.state === "dropped")
    out.push({
      id: "change",
      label: "Autre séance ou activité",
    });
  if ((a.state === "planned" || a.state === "stopped") && a.target)
    out.push({ id: "drop", label: DROP_ACTION[a.mode] });
  if (a.state === "done" && a.undoable) out.push({ id: "undeclare", label: "Pas fait" });
  return out;
}
