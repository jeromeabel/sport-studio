import { effortText } from "./parcours.ts";
import { hasTests } from "./bilan-days.ts";
import { toExercise, toProgramme, toSeance, type Bundle } from "./bundle.ts";
import { addDays, plannedTestsOn } from "./calendar.ts";
import { activityEntry, declaredSeanceEntry, moveEntry } from "./gestures.ts";
import { dayMonth } from "./home.ts";
import { moveTargets } from "./imprevu.ts";
import type { ActivityEntry, ImprevuEntry, JournalEntry, SeanceEntry } from "./journal.ts";
import { allNotes, DAY_NOTE_SUBJECT } from "./notes.ts";
import { planName, sorteOf, weekMinutes, type Sorte } from "./plan-grid.ts";
import { monthTitle } from "./print.ts";
import { resolveSchedule } from "./programme.ts";
import type { Repere } from "./reperes.ts";
import { reponseTo } from "./reponses.ts";
import type { DayItem, Exercise, Programme, Seance } from "./schema.ts";
import type { Studio } from "./studio.ts";
import {
  dayOf,
  effectiveItems,
  imprevuFor,
  isItemDone,
  itemKey,
  mondayOf,
  programmeWeek,
  weekAt,
  weekDates,
} from "./week.ts";

/** Ce que le calendrier du studio lit : le plan en cours résolu, et le journal vivant. */
export type CalendarContext = {
  bundle: Bundle;
  seances: Seance[];
  exercises: Exercise[];
  entries: JournalEntry[];
  today: string;
};

export type LineStatus =
  "done" | "planned" | "today" | "missed" | "stopped" | "moved" | "replaced" | "dropped";

export type DayLine = {
  key: string;
  item: DayItem;
  name: string;
  /** Durée, compte, provenance : texte discret après le nom. */
  detail: string;
  status: LineStatus;
  statusText: string;
  sorte: Sorte | null;
  /** « Je l'ai fait » possible. */
  canDo: boolean;
  /** Décaler au lendemain : la date, ou pourquoi non ; `null` = pas proposé. */
  move: { to: string } | { why: string } | null;
  /** Entrée née d'un simple geste, qu'un geste peut encore défaire. */
  undo: SeanceEntry | ActivityEntry | ImprevuEntry | null;
};

export type CalendarNote = {
  key: string;
  /** Exercice ou test dont parle la note. */
  about: string | null;
  text: string;
  answer: string | null;
  /** La note a changé depuis la réponse. */
  stale: boolean;
};

export type CalendarDay = {
  date: string;
  today: boolean;
  past: boolean;
  lines: DayLine[];
  tests: string[];
  notes: CalendarNote[];
};

export type Dot = { sorte: Sorte | null; state: "done" | "planned" | "missed" };
export type MonthCell = { date: string; outside: boolean; dots: Dot[] };

const DOTS_MAX = 3;
const TESTS_MAX = 3;

export function calendarContext(a: {
  studio: Studio;
  programme: Programme | null;
  /** Entrées non effacées. */
  entries: JournalEntry[];
  today: string;
}): CalendarContext {
  const { studio, programme: p } = a;
  const weeks = p ? resolveSchedule(p, studio.seances).weeks : [];
  return {
    bundle: {
      manifest: { format: 2, compiledAt: `${a.today}T00:00:00Z` },
      exos: studio.exercises.map(toExercise),
      seances: studio.seances.map(toSeance),
      programme: p && weeks.length > 0 ? toProgramme(p, weeks) : null,
      conseils: [],
      reperes: studio.reperes ?? [],
      reponses: studio.reponses ?? [],
    },
    seances: studio.seances,
    exercises: studio.exercises,
    entries: a.entries,
    today: a.today,
  };
}

const testLabel = (r: Repere): string => r.court ?? r.label;

/** Nom d'une séance ; disparue du studio, son identifiant rendu lisible. */
function seanceName(c: CalendarContext, slug: string): string {
  const s = c.seances.find((x) => x.slug === slug);
  if (s) return planName(s);
  const words = slug.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Nom d'un élément cité par le journal : séance, ou activité du plan. */
function keyName(c: CalendarContext, key: string): string {
  if (c.seances.some((s) => s.slug === key)) return seanceName(c, key);
  for (const w of c.bundle.programme?.schedule ?? [])
    for (const d of Object.values(w.days))
      for (const i of d?.items ?? []) if ("activity" in i && i.activity === key) return i.label;
  return seanceName(c, key);
}

/** `null` aussi pour un bilan : il mesure, il n'entraîne pas. */
const sorteIn = (c: CalendarContext, item: DayItem): Sorte | null => {
  const seance = "seance" in item && c.seances.find((s) => s.slug === item.seance);
  if (seance && hasTests(seance)) return null;
  return sorteOf(item, { seances: c.seances, exercises: c.exercises });
};

const flag = (c: CalendarContext, slug: string, name: "quick" | "daily"): boolean =>
  c.seances.find((s) => s.slug === slug)?.[name] === true;

/** La plus détaillée de chaque groupe : une séance notée au téléphone et à l'ordinateur. */
function richest<T extends JournalEntry>(
  list: T[],
  key: (e: T) => string,
  weight: (e: T) => number,
) {
  const best = new Map<string, T>();
  for (const e of list) {
    const known = best.get(key(e));
    if (!known || weight(e) > weight(known)) best.set(key(e), e);
  }
  return [...best.values()];
}

const seanceWeight = (e: SeanceEntry): number =>
  e.steps.length * 100_000 + e.durationSec + (e.note.trim() ? 0.5 : 0);

function logDetail(e: SeanceEntry): string {
  const did = e.steps.filter((s) => s.state === "done").length;
  const of = e.plannedSteps ?? e.steps.length;
  return [
    ...(e.durationSec > 0 ? [`en ${Math.max(1, Math.round(e.durationSec / 60))} min`] : []),
    ...(did < of ? [`${did} exercice${did > 1 ? "s" : ""} sur ${of}`] : []),
  ].join(" · ");
}

function plannedDetail(c: CalendarContext, item: DayItem, date: string): string {
  if ("activity" in item) {
    const [min, max] = item.minutes ?? [];
    if (min === undefined) return "";
    return min === max ? `${min} min` : `${min} à ${max} min`;
  }
  const seance = c.seances.find((s) => s.slug === item.seance);
  if (!seance) return "";
  const p = c.bundle.programme;
  const minutes =
    p && weekAt(p, date) !== null
      ? weekMinutes(seance, programmeWeek(p, date).plan, dayOf(date))
      : c.bundle.seances.find((s) => s.slug === item.seance)?.minutes;
  return minutes ? `${minutes} min` : "";
}

function moveOf(c: CalendarContext, key: string, date: string): DayLine["move"] {
  const p = c.bundle.programme;
  // Le dimanche, le lendemain est dans une autre semaine : rien à proposer ni à expliquer.
  if (!p || date < c.today || dayOf(date) === "dim") return null;
  const to = addDays(date, 1);
  const a = { bundle: c.bundle, date, today: c.today, seance: key, entries: c.entries, busy: true };
  if (moveTargets(a).includes(to)) return { to };
  const plan = weekAt(p, to) === null ? undefined : programmeWeek(p, to).plan.days[dayOf(to)];
  return effectiveItems(plan, to, c.entries, c.bundle).some((i) => itemKey(i) === key)
    ? { why: "Déjà prévu le lendemain." }
    : { why: "Il faut 48 h entre deux jours de jambes." };
}

/** Noté d'un simple geste, sans durée : l'élément garde celle du plan. */
function doneLines(
  c: CalendarContext,
  date: string,
  on: JournalEntry[],
  due: DayItem[],
): DayLine[] {
  const base = { status: "done", statusText: "Fait", canDo: false, move: null } as const;
  const seances = richest(
    on.filter(
      (e): e is SeanceEntry =>
        e.kind === "seance" && e.status !== "stopped" && !flag(c, e.seance, "quick"),
    ),
    (e) => e.seance,
    seanceWeight,
  ).map((e): DayLine => {
    const item: DayItem = { seance: e.seance };
    return {
      ...base,
      key: `fait-${e.id}`,
      item,
      name: seanceName(c, e.seance),
      detail: logDetail(e) || plannedDetail(c, item, date),
      sorte: sorteIn(c, item),
      undo: e.status === "declared" && !e.note.trim() && e.pain === undefined ? e : null,
    };
  });
  const activities = richest(
    on.filter((e): e is ActivityEntry => e.kind === "activity"),
    (e) => e.activity ?? e.label,
    (e) => (e.durationMin ?? 0) + (e.distanceKm ?? 0) + (e.note?.trim() ? 0.5 : 0),
  ).map((e): DayLine => {
    const item = { ...(e.activity && { activity: e.activity }), label: e.label } as DayItem;
    const inPlan = due.find((i) => itemKey(i) === itemKey(item));
    return {
      ...base,
      key: `fait-${e.id}`,
      item,
      name: e.label,
      detail: effortText(e)
        ? `${e.durationMin ? "en " : ""}${effortText(e)}`
        : inPlan
          ? plannedDetail(c, inPlan, date)
          : "",
      sorte: "souffle",
      undo: !effortText(e) && !e.note?.trim() ? e : null,
    };
  });
  return [...seances, ...activities];
}

/** Hors plan d'abord, puis l'ordre du plan : un geste ne déplace aucune ligne. */
function inPlanOrder(lines: DayLine[], due: DayItem[]): DayLine[] {
  const keys = due.map(itemKey);
  const rank = (l: DayLine) => keys.indexOf(itemKey(l.item));
  return [...lines].sort((a, b) => rank(a) - rank(b));
}

export function calendarDay(c: CalendarContext, date: string): CalendarDay {
  const p = c.bundle.programme;
  const past = date < c.today;
  const today = date === c.today;
  const on = c.entries.filter((e) => e.date === date);
  const plan =
    p && weekAt(p, date) !== null ? programmeWeek(p, date).plan.days[dayOf(date)] : undefined;
  const due = effectiveItems(plan, date, c.entries, c.bundle);
  const done = doneLines(c, date, on, due);
  const doneSeances = new Set(done.flatMap((l) => ("seance" in l.item ? [l.item.seance] : [])));

  const stopped = richest(
    on.filter(
      (e): e is SeanceEntry =>
        e.kind === "seance" &&
        e.status === "stopped" &&
        !flag(c, e.seance, "quick") &&
        !doneSeances.has(e.seance),
    ),
    (e) => e.seance,
    seanceWeight,
  ).map((e): DayLine => {
    const item: DayItem = { seance: e.seance };
    return {
      key: `arret-${e.id}`,
      item,
      name: seanceName(c, e.seance),
      detail: logDetail(e),
      status: "stopped",
      statusText: "Arrêtée",
      sorte: sorteIn(c, item),
      canDo: date <= c.today && c.seances.some((s) => s.slug === e.seance),
      move: null,
      undo: null,
    };
  });
  const stoppedKeys = new Set(stopped.map((l) => itemKey(l.item)));

  // Un choix par élément : le dernier. Fait ce jour-là, il ne compte plus.
  const keys = [...new Set(on.flatMap((e) => (e.kind === "imprevu" ? [e.seance] : [])))];
  const changed = keys.flatMap((key): DayLine[] => {
    const e = imprevuFor(on, date, key)!;
    const isSeance = c.seances.some((s) => s.slug === key);
    const item = (
      isSeance ? { seance: key } : { activity: key, label: keyName(c, key) }
    ) as DayItem;
    if (isItemDone(item, date, on) || isItemDone({ seance: key }, date, on)) return [];
    if (e.choice === "replaced" && isItemDone({ seance: e.replacement! }, date, on)) return [];
    const bare = !e.note?.trim() && e.pain === undefined && !e.progress;
    const arrived = e.to !== undefined && isItemDone(item, e.to, c.entries);
    const [status, statusText]: [LineStatus, string] =
      e.choice === "moved"
        ? ["moved", `Décalé au ${dayMonth(e.to!)}`]
        : e.choice === "replaced"
          ? ["replaced", `Remplacé par ${keyName(c, e.replacement!)}`]
          : ["dropped", "Retiré"];
    return [
      {
        key: `choix-${key}`,
        item,
        name: keyName(c, key),
        detail: "",
        status,
        statusText,
        sorte: sorteIn(c, item),
        canDo: false,
        move: null,
        undo: e.choice === "moved" && bare && !arrived ? e : null,
      },
    ];
  });

  // Un jour passé où autre chose a été fait : le prévu laissé de côté n'est pas rappelé.
  // Un simple « Je l'ai fait » ne cache rien, les autres éléments du jour restent à cocher.
  const settled =
    past &&
    done.some(
      (l) => l.undo === null && (!("seance" in l.item) || !flag(c, l.item.seance, "daily")),
    );
  const planned = due
    .filter(
      (i) =>
        !(settled && !i.movedFrom) &&
        !keys.includes(itemKey(i)) &&
        !stoppedKeys.has(itemKey(i)) &&
        !("seance" in i && flag(c, i.seance, "quick")) &&
        !isItemDone(i, date, c.entries),
    )
    .map(({ movedFrom, ...item }): DayLine => {
      const status: LineStatus = today ? "today" : past ? "missed" : "planned";
      return {
        key: `prevu-${itemKey(item)}`,
        item,
        name: "seance" in item ? seanceName(c, item.seance) : item.label,
        detail: [
          plannedDetail(c, item, date),
          ...(movedFrom ? [`venu du ${dayMonth(movedFrom)}`] : []),
        ]
          .filter(Boolean)
          .join(" · "),
        status,
        statusText: today ? "Aujourd'hui" : past ? "Rien de noté" : "Prévu",
        sorte: sorteIn(c, item),
        canDo: date <= c.today,
        move: moveOf(c, itemKey(item), date),
        undo: null,
      };
    });

  return {
    date,
    today,
    past,
    lines: inPlanOrder([...done, ...stopped, ...changed, ...planned], due),
    tests: dayTests(c, date),
    notes: dayNotes(c, on),
  };
}

function dayTests(c: CalendarContext, date: string): string[] {
  const measured = c.entries.filter(
    (e) => e.kind === "releve" && e.mode !== "inconnu" && e.mode !== "passe",
  );
  const byTest = new Map(
    measured.flatMap((e) =>
      e.kind === "releve" && e.date === date ? [[e.repere, e] as const] : [],
    ),
  );
  const noted = [...byTest.values()].map((e) => {
    const r = c.bundle.reperes?.find((x) => x.slug === e.repere);
    return `Test : ${r ? testLabel(r) : e.label}, ${e.text}${e.mode === "declare" ? " (estimé)" : ""}`;
  });
  const week = new Set(weekDates(date));
  const open = plannedTestsOn(c.bundle, date).filter(
    (r) => !measured.some((e) => e.kind === "releve" && e.repere === r.slug && week.has(e.date)),
  );
  return [
    ...(noted.length > TESTS_MAX ? [`${noted.length} tests notés`] : noted),
    ...(open.length
      ? [`Test : ${open.map(testLabel).join(", ")}${date < c.today ? ", rien de noté" : ""}`]
      : []),
  ];
}

/** Notes sur l'appli elle-même : utiles, mais après celles du corps. */
const ABOUT_APP = /^\s*(ui|bug)\b/i;

/** Celles que le coach a commentées d'abord, celles qui parlent de l'appli à la fin. */
function dayNotes(c: CalendarContext, on: JournalEntry[]): CalendarNote[] {
  const kinds = new Map(on.map((e) => [e.id, e.kind]));
  const rank = (n: CalendarNote) => (n.answer ? 0 : ABOUT_APP.test(n.text) ? 2 : 1);
  return allNotes(c.bundle, on)
    .map((r): CalendarNote => {
      const answer = reponseTo(r, c.bundle.reponses ?? []);
      const named =
        r.step !== undefined || ["releve", "endroit"].includes(kinds.get(r.entryId) ?? "");
      return {
        key: r.step === undefined ? r.entryId : `${r.entryId}#${r.step}`,
        about: named && r.subject !== DAY_NOTE_SUBJECT ? r.subject : null,
        text: r.text,
        answer: answer?.reponse.text ?? null,
        stale: answer?.stale ?? false,
      };
    })
    .sort((a, b) => rank(a) - rank(b));
}

export function calendarWeek(
  c: CalendarContext,
  date: string,
): { title: string; week: number | null; days: CalendarDay[] } {
  const monday = mondayOf(date);
  return {
    title: `Semaine du ${dayMonth(monday)}`,
    week: weekAt(c.bundle.programme, monday),
    days: weekDates(date).map((d) => calendarDay(c, d)),
  };
}

const DOT_STATE: Partial<Record<LineStatus, Dot["state"]>> = {
  done: "done",
  planned: "planned",
  today: "planned",
  missed: "missed",
};

function dotsOf(d: CalendarDay): Dot[] {
  return d.lines
    .flatMap((l): Dot[] => {
      const state = l.status === "stopped" ? (d.past ? "missed" : "planned") : DOT_STATE[l.status];
      return state ? [{ sorte: l.sorte, state }] : [];
    })
    .slice(0, DOTS_MAX);
}

const shiftMonth = (month: string, by: number): string => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1 + by, 1)).toISOString().slice(0, 7);
};

/** Un mois en semaines entières ; `prev` et `next` s'arrêtent où il n'y a plus rien à voir. */
export function studioMonth(
  c: CalendarContext,
  month: string,
): { title: string; prev: string | null; next: string | null; cells: MonthCell[] } {
  const p = c.bundle.programme;
  const known = [
    c.today,
    ...(p ? [p.start, addDays(p.start, p.weeks * 7 - 1)] : []),
    ...c.entries.map((e) => e.date),
  ]
    .map((d) => d.slice(0, 7))
    .sort();
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const cells: MonthCell[] = [];
  for (let d = mondayOf(`${month}-01`); d <= weekDates(last)[6]!; d = addDays(d, 1))
    cells.push({ date: d, outside: d.slice(0, 7) !== month, dots: dotsOf(calendarDay(c, d)) });
  const title = monthTitle(month);
  return {
    title: title.charAt(0).toUpperCase() + title.slice(1),
    prev: month > known[0]! ? shiftMonth(month, -1) : null,
    next: month < known.at(-1)! ? shiftMonth(month, 1) : null,
    cells,
  };
}

/** « Je l'ai fait » : l'entrée à écrire, la même que celle du téléphone. */
export function doneEntry(l: DayLine, date: string, now: string): SeanceEntry | ActivityEntry {
  if ("seance" in l.item) return declaredSeanceEntry({ date, seance: l.item.seance, now });
  return activityEntry({ date, label: l.item.label, activity: l.item.activity, now });
}

/** « Décaler au lendemain » ; `null` si ce n'est pas permis. */
export function moveToNextDay(
  c: CalendarContext,
  l: DayLine,
  date: string,
  now: string,
): ImprevuEntry | null {
  if (!l.move || !("to" in l.move)) return null;
  const p = c.bundle.programme;
  const week = weekAt(p, date);
  return moveEntry({
    date,
    seance: itemKey(l.item),
    ...(p && week !== null && { programme: p.slug, week }),
    now,
    to: l.move.to,
  });
}
