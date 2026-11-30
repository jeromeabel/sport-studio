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
import { isStepPlayable } from "./player.ts";
import { isHardLegStep } from "./rules.ts";
import type { Day } from "./schema.ts";
import {
  dayOf,
  effectiveItems,
  imprevuFor,
  isItemDone,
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

const MAX_LIGHT = 3;

const dayName = (date: string): string => DAY_NAMES[dayOf(date)].toLowerCase();

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Jours où décaler `seance` (prévue le `date`) : après `today`, même semaine, sans séance au
 * programme ni séance déjà décalée vers eux ; charge dure jambes → ni veille ni lendemain d'une
 * autre charge dure (prévue, décalée ou faite au journal).
 */
export function moveTargets(a: {
  bundle: Bundle;
  date: string;
  today: string;
  seance: string;
  entries: JournalEntry[];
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
    if (effectiveItems(planOf(d), d, entries, a.bundle).some((i) => "seance" in i)) return false;
    return !legs || (!hardOn(shiftDate(d, -1)) && !hardOn(shiftDate(d, 1)));
  });
}

/**
 * Choix proposés, dans l'ordre : décaler, séance légère (avec au moins une étape jouée ce jour-là),
 * repos (santé) ou laisser tomber. Séance légère seulement pour une séance d'aujourd'hui.
 * Hors programme (accès rapide, « Toutes les séances ») : seulement repos ou laisser tomber.
 */
export function imprevuOptions(a: {
  bundle: Bundle;
  date: string;
  today: string;
  seance: string;
  reason: ImprevuReason;
  inProgramme: boolean;
  entries: JournalEntry[];
  painOver3: boolean;
}): ImprevuOption[] {
  const health = a.reason === "health";
  const day = dayOf(a.date);
  const moved: ImprevuOption[] = a.inProgramme
    ? moveTargets(a).map((to) => ({ choice: "moved", to, label: `Décaler à ${dayName(to)}` }))
    : [];
  const replaced: ImprevuOption[] =
    // Jour passé (clé manquée) : la séance légère serait faite aujourd'hui, pas ce jour-là.
    health || a.painOver3 || !a.inProgramme || a.date !== a.today
      ? []
      : a.bundle.seances
          .filter((s) => s.light && s.slug !== a.seance)
          .filter((s) => s.phases.some((ph) => ph.steps.some((st) => isStepPlayable(st, day))))
          .slice(0, MAX_LIGHT)
          .map((s) => ({
            choice: "replaced",
            replacement: s.slug,
            label: `Séance légère : ${s.title}`,
          }));
  const last: ImprevuOption = health
    ? { choice: "rest", label: "Repos" }
    : { choice: "dropped", label: "Laisser tomber" };
  return [...moved, ...replaced, last];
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

/**
 * « Annuler » un imprévu : aujourd'hui ou un jour passé de la semaine en cours (même fenêtre
 * que le bouton Imprévu d'un jour clé passé). Pas une séance décalée déjà faite à son jour
 * cible : l'imprévu a servi, l'effacer laisserait la séance faite hors de son jour.
 */
export function canUndoImprevu(e: ImprevuEntry, today: string, entries: JournalEntry[]): boolean {
  if (e.date > today || !weekDates(today).includes(e.date)) return false;
  if (e.choice === "moved" && e.to && isItemDone({ seance: e.seance }, e.to, entries)) return false;
  return true;
}
