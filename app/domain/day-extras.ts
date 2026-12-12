import type { Bundle } from "./bundle.ts";
import { pauseCount } from "./gestures.ts";
import type { JournalEntry, SeanceEntry } from "./journal.ts";
import type { SeanceType } from "./schema.ts";
import { dayOf, isItemDone } from "./week.ts";

/** Libellé affiché des séances `daily` et des pauses, partout (téléphone et studio). */
export const DAILY_LABEL = "Petits plus";
/** Autres éléments du programme le même jour. */
export const SECONDARY_LABEL = "Aussi au programme";

export type DailyRow = {
  slug: string;
  title: string;
  type?: SeanceType;
  minutes?: number;
  /** Suit `isItemDone` : une entrée séance non arrêtée (ou une activité `replaces` la séance) ce jour-là. */
  done: boolean;
  /** Entrée montrée (la dernière), pour ne pas la répéter dans « Aussi ». */
  entryId?: string;
  /** Dernière déclaration, seule annulable ; absente si faite au lecteur. */
  declaredId?: string;
  canToggle: boolean;
  /** Séance à étapes : aujourd'hui, la rangée ouvre la fiche (▶) au lieu de basculer « Fait ». */
  startable: boolean;
};

export type PauseRow = {
  slug: string;
  title: string;
  type?: SeanceType;
  minutes?: number;
  count: number;
  /** « 2 aujourd'hui » (aujourd'hui) ou « 2 » (jour passé) ; la durée devant si la séance en a une (« 5 min · 2 aujourd'hui »). */
  label: string;
  interactive: boolean;
  /** Pause à étapes : aujourd'hui, la rangée ouvre la fiche (▶) au lieu de « Fait ». */
  startable: boolean;
  lastDeclaredId?: string;
};

/** Une séance « à étapes » se lance au lecteur ; sans étape, elle ne peut qu'être cochée. */
export const hasSteps = (s: { phases: { steps: unknown[] }[] }): boolean =>
  s.phases.some((p) => p.steps.length > 0);

const seanceEntries = (entries: JournalEntry[], date: string, slug: string): SeanceEntry[] =>
  entries.filter(
    (e): e is SeanceEntry => e.kind === "seance" && e.date === date && e.seance === slug,
  );

/** État d'une séance un jour donné : faite (réelle ou déclarée), entrée montrée, déclaration annulable. */
export function seanceDayState(
  entries: JournalEntry[],
  date: string,
  slug: string,
): Pick<DailyRow, "done" | "entryId" | "declaredId"> {
  const mine = seanceEntries(entries, date, slug);
  const declared = mine.findLast((e) => e.status === "declared");
  const real = mine.findLast((e) => e.status !== "declared" && e.status !== "stopped");
  const stopped = mine.findLast((e) => e.status === "stopped");
  const shown = real ?? declared ?? stopped;
  return {
    done: Boolean(real ?? declared),
    ...(shown && { entryId: shown.id }),
    ...(declared && !real && { declaredId: declared.id }),
  };
}

/** Séances « chaque jour » du bundle (dans son ordre), sauf l'élément principal du jour. */
export function dailyRows(a: {
  bundle: Bundle;
  entries: JournalEntry[];
  date: string;
  today: string;
  mainSlug?: string;
}): DailyRow[] {
  return a.bundle.seances
    .filter((s) => s.daily && s.slug !== a.mainSlug)
    .map((s) => ({
      slug: s.slug,
      title: s.title,
      ...(s.type && { type: s.type }),
      ...(s.minutes !== undefined && { minutes: s.minutes }),
      ...seanceDayState(a.entries, a.date, s.slug),
      // Comme un élément du programme : une entrée qui la remplace (`replaces`) la tient aussi.
      done: isItemDone({ seance: s.slug }, a.date, a.entries),
      canToggle: a.date <= a.today,
      startable: hasSteps(s),
    }));
}

/**
 * Pauses (séances `quick`) : toutes aujourd'hui du lundi au vendredi (pauses de bureau), seulement
 * les faites le week-end et un jour passé.
 */
export function pauseRows(a: {
  bundle: Bundle;
  entries: JournalEntry[];
  date: string;
  today: string;
}): PauseRow[] {
  if (a.date > a.today) return [];
  const isToday = a.date === a.today;
  const weekend = ["sam", "dim"].includes(dayOf(a.date));
  return a.bundle.seances
    .filter((s) => s.quick)
    .map((s) => {
      const count = pauseCount(a.entries, a.date, s.slug);
      const last = seanceEntries(a.entries, a.date, s.slug).findLast(
        (e) => e.status === "declared",
      );
      return {
        slug: s.slug,
        title: s.title,
        ...(s.type && { type: s.type }),
        ...(s.minutes !== undefined && { minutes: s.minutes }),
        count,
        label: [
          s.minutes !== undefined && `${s.minutes} min`,
          isToday ? `${count} aujourd'hui` : String(count),
        ]
          .filter(Boolean)
          .join(" · "),
        interactive: isToday,
        startable: hasSteps(s),
        ...(last && { lastDeclaredId: last.id }),
      };
    })
    .filter((r) => (isToday && !weekend) || r.count > 0);
}
