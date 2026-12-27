import type { Bundle } from "./bundle.ts";
import { dayCard } from "./day-card.ts";
import { liveEntries, type JournalEntry } from "./journal.ts";
import { dayOf, dayStatus, programmeWeek, weekDates } from "./week.ts";

/**
 * Jour tenu : élément principal effectif fait (séance, séance légère `replaces`, activité cochée)
 * (`dayStatus` à `done`). Un imprévu, repos santé compris, n'est pas un jour tenu. Jour sans
 * élément principal (repos, avant le début du programme, pas de programme) : tenu si une activité
 * ou une séance hors accès rapide y est enregistrée, même si un élément décalé y attend encore
 * hors programme.
 */
export function isHeldDay(date: string, entries: JournalEntry[], bundle: Bundle | null): boolean {
  const p = bundle?.programme ?? null;
  const pw = p ? programmeWeek(p, date) : null;
  const during = pw?.phase === "during";
  const plan = during ? pw.plan.days[dayOf(date)] : undefined;
  // Hors programme, un élément décalé vers ce jour n'en devient pas le principal.
  const counted = during
    ? entries
    : entries.filter((e) => !(e.kind === "imprevu" && e.choice === "moved" && e.to === date));
  return dayStatus({ date, today: date, start: null, plan, entries: counted, bundle }) === "done";
}

function shift(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Jours de `from` à `to` inclus. */
function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) out.push(d);
  return out;
}

export interface HeldWeek {
  held: number;
  planned: number | null;
  extra: number;
}

/**
 * Jours tenus d'une semaine (celle de `date`), le seul calcul : écran, fin de séance, `coach:revue`.
 * Prévu = jour avec un élément principal effectif (séance décalée : jour d'arrivée ; « Pas
 * aujourd'hui » : sorti du prévu), jours à venir compris ; `held` = prévus tenus ; `extra` = jours
 * tenus sans rien de prévu. Sans programme ou sans rien de prévu : `planned` à `null`, `held` =
 * tous les jours tenus. Jamais un jour après `today`.
 */
export function heldWeek(a: {
  bundle: Bundle | null;
  entries: readonly JournalEntry[];
  date: string;
  today: string;
}): HeldWeek {
  const entries = liveEntries(a.entries);
  const dates = weekDates(a.date);
  const held = (d: string) => d <= a.today && isHeldDay(d, entries, a.bundle);
  const cards = a.bundle
    ? dates.map((date) => {
        const p = a.bundle!.programme;
        const pw = p ? programmeWeek(p, date) : null;
        return dayCard({
          bundle: a.bundle!,
          entries,
          adjustments: [],
          date,
          today: a.today,
          week: pw?.phase === "during" ? pw.week : null,
          session: null,
        }).state;
      })
    : [];
  const isPlanned = (i: number) => {
    const s = cards[i];
    return s !== undefined && s !== "empty" && s !== "dropped" && s !== "moved";
  };
  const planned = dates.filter((_, i) => isPlanned(i)).length;
  if (planned === 0) return { held: dates.filter(held).length, planned: null, extra: 0 };
  return {
    held: dates.filter((d, i) => isPlanned(i) && cards[i] === "done" && d <= a.today).length,
    planned,
    extra: dates.filter((d, i) => !isPlanned(i) && held(d)).length,
  };
}

/** Jours tenus du mois (`AAAA-MM`), du 1er à `today` : tous, « en plus » compris. */
export function heldMonth(a: {
  bundle: Bundle | null;
  entries: readonly JournalEntry[];
  month: string;
  today: string;
}): number {
  const entries = liveEntries(a.entries);
  const end = shift(`${shift(`${a.month}-01`, 31).slice(0, 8)}01`, -1);
  const last = end < a.today ? end : a.today;
  return datesBetween(`${a.month}-01`, last).filter((d) => isHeldDay(d, entries, a.bundle)).length;
}

const daysHeld = (n: number) => `${n} ${n > 1 ? "jours tenus" : "jour tenu"}`;

/** « 3 jours tenus sur 4 prévus », ou « 3 jours tenus » sans prévu. */
export function heldWeekText(w: HeldWeek): string {
  return w.planned === null
    ? daysHeld(w.held)
    : `${daysHeld(w.held)} sur ${w.planned} prévu${w.planned > 1 ? "s" : ""}`;
}

/** « Et 2 jours en plus », `null` sans jour en plus. */
export function heldExtraText(w: HeldWeek): string | null {
  return w.extra > 0 ? `Et ${w.extra} jour${w.extra > 1 ? "s" : ""} en plus` : null;
}

/** « 6 jours tenus » : le mois ne dit pas « prévus » (le bundle ne porte que le programme actif). */
export const heldMonthText = daysHeld;
