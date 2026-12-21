import type { Bundle } from "./bundle.ts";
import { DAY_NAMES } from "./home.ts";
import {
  IMPREVU_REASON_TEXT,
  imprevuId,
  type ImprevuEntry,
  type ImprevuReason,
  type JournalEntry,
  type Pain,
} from "./journal.ts";
import { isHardLegStep } from "./rules.ts";
import type { Day } from "./schema.ts";
import {
  dayOf,
  effectiveItems,
  imprevuFor,
  itemKey,
  principalItem,
  programmeWeek,
  weekDates,
} from "./week.ts";

export { imprevuFor };

/** Seul texte santé de l'imprévu. */
export const HEALTH_LINE = "En cas de doute, voir avec le soignant.";

/** Même règle que `checkProgramme`, appliquée au bundle ; séance inconnue → non. */
export function isHardLegSeance(bundle: Bundle, seance: string, day: Day): boolean {
  const s = bundle.seances.find((x) => x.slug === seance);
  return !!s?.phases.some((ph) => ph.steps.some((st) => isHardLegStep(st, day, bundle.exos)));
}

export type ImprevuOption =
  | { choice: "moved"; to: string; label: string }
  | { choice: "replaced"; replacement: string; label: string }
  | { choice: "rest"; label: "Repos" }
  | { choice: "dropped"; label: "Laisser tomber" };

const dayName = (date: string): string => DAY_NAMES[dayOf(date)].toLowerCase();

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Jours où décaler `seance` (slug, ou identifiant d'activité ; prévue le `date`) : après `today`, même semaine, sans séance au
 * programme ni séance déjà décalée vers eux ; charge dure jambes → ni veille ni lendemain d'une
 * autre charge dure (prévue, décalée ou faite au journal).
 */
export function moveTargets(a: {
  bundle: Bundle;
  date: string;
  today: string;
  seance: string;
  entries: JournalEntry[];
  /** Jour déjà occupé par une autre séance accepté (« Reporter à demain ») ; 48 h jambes gardées. */
  busy?: boolean;
}): string[] {
  const p = a.bundle.programme;
  if (!p) return [];
  // Refaire un choix écrase l'imprévu en cours : il ne compte pas.
  const ownId = imprevuId(a.date, a.seance);
  const entries = a.entries.filter((e) => e.id !== ownId);
  const planOf = (d: string) => programmeWeek(p, d).plan.days[dayOf(d)];
  const withdrawn = (d: string, s: string) =>
    (d === a.date && s === a.seance) || imprevuFor(entries, d, s) !== undefined;

  const hardOn = (d: string): boolean => {
    const day = dayOf(d);
    const hard = (s: string) => isHardLegSeance(a.bundle, s, day);
    const plan = planOf(d);
    const main = plan && principalItem(plan);
    const planned = !!main && "seance" in main && !withdrawn(d, main.seance) && hard(main.seance);
    const moved = effectiveItems(undefined, d, entries, a.bundle).some(
      (i) => "seance" in i && !withdrawn(d, i.seance) && hard(i.seance),
    );
    const logged = entries.some((e) => e.kind === "seance" && e.date === d && hard(e.seance));
    return planned || moved || logged;
  };

  const legs = isHardLegSeance(a.bundle, a.seance, dayOf(a.date));
  return weekDates(a.date).filter((d) => {
    if (d <= a.today || d === a.date) return false;
    const there = effectiveItems(planOf(d), d, entries, a.bundle);
    // Une activité ne se reporte pas sur un jour où elle est déjà prévue.
    if (there.some((i) => itemKey(i) === a.seance || (!a.busy && "seance" in i))) return false;
    return !legs || (!hardOn(shiftDate(d, -1)) && !hardOn(shiftDate(d, 1)));
  });
}

/** Issue affichée : « Décalée à jeudi », « Remplacée par … », « Repos noté », « Laissée ». */
export function imprevuOutcome(e: ImprevuEntry, titleOf: (slug: string) => string): string {
  switch (e.choice) {
    case "moved":
      return `Décalée à ${dayName(e.to ?? e.date)}`;
    case "replaced":
      return `Remplacée par ${titleOf(e.replacement ?? "")}`;
    case "rest":
      return "Repos noté";
    case "dropped":
      return "Laissée";
  }
}

/** Ligne de journal : « Imprévu · Fatigue · décalée à jeudi » (issue de `imprevuOutcome`). */
export function imprevuLine(e: ImprevuEntry, titleOf: (slug: string) => string): string {
  const outcome = imprevuOutcome(e, titleOf);
  const issue = outcome.charAt(0).toLowerCase() + outcome.slice(1);
  const reason = e.reason === undefined ? "" : `${IMPREVU_REASON_TEXT[e.reason]} · `;
  return `Imprévu · ${reason}${issue}`;
}

/**
 * Entrée de journal d'un choix : id déterministe, seuls les champs du choix. `updatedAt` (`now`,
 * maintenant par défaut) : refaire un geste écrase le même id, l'import garde le plus récent.
 */
export function buildImprevuEntry(a: {
  date: string;
  seance: string;
  reason?: ImprevuReason;
  option: ImprevuOption;
  programme?: string;
  week?: number;
  progress?: { done: number; of: number };
  pain?: Pain;
  now?: string;
}): ImprevuEntry {
  const o = a.option;
  return {
    kind: "imprevu",
    id: imprevuId(a.date, a.seance),
    date: a.date,
    seance: a.seance,
    ...(a.programme !== undefined && { programme: a.programme }),
    ...(a.week !== undefined && { week: a.week }),
    ...(a.reason !== undefined && { reason: a.reason }),
    choice: o.choice,
    ...(o.choice === "moved" && { to: o.to }),
    ...(o.choice === "replaced" && { replacement: o.replacement }),
    ...(a.progress !== undefined && { progress: a.progress }),
    ...(a.pain !== undefined && { pain: a.pain }),
    updatedAt: a.now ?? new Date().toISOString(),
  };
}
