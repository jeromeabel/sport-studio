import { dayCell, plannedTestsOn, type CalInput, type MarkSubject } from "./calendar.ts";
import { dailyRows } from "./day-extras.ts";
import { minutesText } from "./dose-view.ts";
import { dayNoteOf } from "./gestures.ts";
import { DAY_NAMES, fullDay } from "./home.ts";
import type { SeanceEntry } from "./journal.ts";
import { DAY_NOTE_SUBJECT, notePreview } from "./notes.ts";
import { releveAt } from "./reperes.ts";
import type { DayItem } from "./schema.ts";
import {
  dayOf,
  effectiveItems,
  imprevuFor,
  isItemDone,
  itemKey,
  principalItem,
  programmeWeek,
} from "./week.ts";

export type AgendaKind = "main" | "secondary" | "daily" | "test";
export type AgendaLine = {
  kind: AgendaKind;
  title: string;
  /** Pour l'icône côté web ; `null` pour un test. */
  subject: MarkSubject | null;
  /** « 20 min · Prévu » ; sans durée connue : l'état seul. */
  sub: string;
};
export type DayAgenda = { date: string; heading: string; lines: AgendaLine[]; note?: string };

export { plannedTestsOn };

const PLANNED = "Prévu";
const joined = (minutes: number | [number, number] | undefined, state: string): string =>
  minutes === undefined
    ? state
    : `${typeof minutes === "number" ? `${minutes} min` : minutesText(minutes)} · ${state}`;
const movedTo = (to: string): string => `Décalé au ${DAY_NAMES[dayOf(to)].toLowerCase()}`;

/** Ce qui est prévu un jour : l'élément principal, les autres, les « Petits plus », les tests. */
export function dayAgenda(a: CalInput, date: string): DayAgenda {
  const { bundle, entries } = a;
  const { card } = dayCell(a, date);
  const pw = bundle.programme ? programmeWeek(bundle.programme, date) : null;
  const plan = pw?.phase === "during" ? pw.plan.days[dayOf(date)] : undefined;
  const items = effectiveItems(plan, date, entries, bundle);
  const main = principalItem({ items });

  const describe = (
    item: DayItem,
  ): { title: string; subject: MarkSubject; minutes?: number | [number, number] } => {
    if ("seance" in item) {
      const s = bundle.seances.find((x) => x.slug === item.seance);
      return {
        title: s?.title ?? item.seance,
        subject: { kind: "seance", ...(s?.type !== undefined && { type: s.type }) },
        ...(s?.minutes !== undefined && { minutes: s.minutes }),
      };
    }
    return {
      title: item.label,
      subject: {
        kind: "activity",
        ...(item.activity !== undefined && { activity: item.activity }),
      },
      ...(item.minutes && { minutes: item.minutes }),
    };
  };

  const stateOfMain = (): string => {
    switch (card.state) {
      case "done":
        return "Fait";
      case "stopped":
        return "Arrêté";
      case "dropped":
        return "Pas ce jour-là";
      case "moved":
        return movedTo(card.to);
      default:
        return PLANNED;
    }
  };

  const stateOfOther = (item: DayItem): string => {
    if (isItemDone(item, date, entries)) return "Fait";
    const change = imprevuFor(entries, date, itemKey(item));
    if (change?.choice === "moved" && change.to !== undefined) return movedTo(change.to);
    if (change) return "Pas ce jour-là";
    const stopped =
      "seance" in item &&
      entries.some(
        (e): e is SeanceEntry =>
          e.kind === "seance" &&
          e.date === date &&
          e.seance === item.seance &&
          e.status === "stopped",
      );
    return stopped ? "Arrêté" : PLANNED;
  };

  const lines: AgendaLine[] = [];
  for (const item of items) {
    const isMain = item === main;
    const d = describe(item);
    lines.push({
      kind: isMain ? "main" : "secondary",
      title: d.title,
      subject: d.subject,
      sub: joined(d.minutes, isMain ? stateOfMain() : stateOfOther(item)),
    });
  }
  // Le principal d'abord, les autres dans l'ordre du programme (tri stable).
  lines.sort((x, y) => Number(y.kind === "main") - Number(x.kind === "main"));

  const shown = new Set(items.map(itemKey));
  const dailies = dailyRows({
    bundle,
    entries,
    date,
    today: a.today,
    ...(main && "seance" in main && { mainSlug: main.seance }),
    // Un jour passé non fait n'est jamais « manqué » : on ne le liste pas.
  }).filter((r) => !shown.has(r.slug) && (r.done || date >= a.today));
  for (const r of dailies)
    lines.push({
      kind: "daily",
      title: r.title,
      subject: { kind: "seance", ...(r.type !== undefined && { type: r.type }) },
      sub: joined(r.minutes, r.done ? "Fait" : PLANNED),
    });

  for (const r of plannedTestsOn(bundle, date))
    lines.push({
      kind: "test",
      title: r.label,
      subject: null,
      sub: releveAt(entries, r.slug, date) ? "Noté" : "Test prévu",
    });

  const text = dayNoteOf(entries, date)?.text.replace(/\s+/g, " ").trim();
  const note = text
    ? notePreview({ entryId: `note-${date}`, date, subject: DAY_NOTE_SUBJECT, text })
    : undefined;
  return { date, heading: fullDay(date), lines, ...(note && { note }) };
}
