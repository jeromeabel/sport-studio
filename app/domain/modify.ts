import { DROP_LABEL, type DayMode } from "./day-card.ts";
import { DAY_NAMES } from "./home.ts";
import { dayOf } from "./week.ts";

/** Un choix de la feuille « Modifier » d'une carte du jour. */
export type ModifyChoice =
  | { id: "move"; label: string; to: string }
  | { id: "change"; label: string }
  | { id: "drop"; label: string };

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
 * Choix de « Modifier », dans l'ordre : reporter (séance, premier jour libre `moveTo`, jamais au
 * passé), changer de séance (toujours), retirer (séance seulement, libellé selon le mode).
 * Une activité ne se reporte ni ne se retire : il ne reste que « Changer de séance ».
 */
export function modifyChoices(a: {
  mode: DayMode;
  today: string;
  seance: boolean;
  moveTo?: string;
}): ModifyChoice[] {
  const out: ModifyChoice[] = [];
  if (a.seance && a.mode !== "past" && a.moveTo !== undefined)
    out.push({ id: "move", label: moveLabel(a.moveTo, a.today), to: a.moveTo });
  out.push({ id: "change", label: "Changer de séance" });
  if (a.seance) out.push({ id: "drop", label: DROP_LABEL[a.mode] });
  return out;
}
