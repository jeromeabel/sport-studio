import { DROP_LABEL, type DayMode } from "./day-card.ts";
import { DAY_NAMES } from "./home.ts";
import { dayOf } from "./week.ts";

/** Un choix de la feuille « Modifier » d'une carte du jour. */
export type ModifyChoice =
  | { id: "move"; label: string; to: string }
  | { id: "change"; label: string }
  | { id: "drop"; label: string }
  | { id: "restore"; label: string }
  | { id: "undeclare"; label: string };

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
 * Choix de « Modifier » selon l'état de la carte, dans l'ordre : reporter (séance, premier jour
 * libre `moveTo`, jamais au passé), changer de séance, puis retirer ou remettre.
 * - prévue : reporter, changer, retirer (une activité : seulement changer) ;
 * - arrêtée : comme prévue, le reste de la séance peut encore changer ;
 * - retirée : reporter, changer, remettre ; décalée : remettre ;
 * - faite : reporter la séance qu'une activité a remplacée (`moveTo`), défaire une déclaration
 *   (`declared`) ; souvent rien.
 */
export function modifyChoices(a: {
  state: ModifiableState;
  mode: DayMode;
  today: string;
  seance: boolean;
  moveTo?: string;
  declared?: boolean;
}): ModifyChoice[] {
  const out: ModifyChoice[] = [];
  if (a.state !== "moved" && a.seance && a.mode !== "past" && a.moveTo !== undefined)
    out.push({ id: "move", label: moveLabel(a.moveTo, a.today), to: a.moveTo });
  if (a.state === "planned" || a.state === "stopped" || a.state === "dropped")
    out.push({
      id: "change",
      label: a.mode === "past" ? "J'ai fait autre chose" : "Changer de séance",
    });
  if ((a.state === "planned" || a.state === "stopped") && a.seance)
    out.push({ id: "drop", label: DROP_LABEL[a.mode] });
  if (a.state === "dropped" || a.state === "moved")
    out.push({
      id: "restore",
      label: a.mode === "today" ? "Remettre aujourd'hui" : "Remettre ce jour-là",
    });
  if (a.state === "done" && a.declared) out.push({ id: "undeclare", label: "Marquer non faite" });
  return out;
}
