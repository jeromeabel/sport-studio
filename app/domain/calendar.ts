import type { Bundle } from "./bundle.ts";
import type { Adjustment } from "./dose-view.ts";
import { cardSummary, dayCard, type CardSubject, type DayCard } from "./day-card.ts";
import { isHeldDay } from "./held.ts";
import type { JournalEntry } from "./journal.ts";
import { MONTHS_FR } from "./print.ts";
import type { Activity, SeanceType } from "./schema.ts";
import { mondayOf, programmeWeek, weekDates } from "./week.ts";

export type Mark = "done" | "planned" | "dropped" | "none";
export type MarkSubject =
  { kind: "seance"; type?: SeanceType } | { kind: "activity"; activity?: Activity };

/** `date + days` jours, en UTC, `AAAA-MM-JJ`. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

const sundayOf = (date: string) => addDays(mondayOf(date), 6);

const cardSubjectToMark = (s: CardSubject): MarkSubject =>
  s.kind === "seance"
    ? { kind: "seance", ...(s.type !== undefined && { type: s.type }) }
    : { kind: "activity", ...(s.activity !== undefined && { activity: s.activity }) };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const titleOf = (bundle: Bundle, slug: string) =>
  bundle.seances.find((s) => s.slug === slug)?.title ?? slug;

export type DoneLine = {
  id: string;
  date: string;
  kind: "seance" | "activity";
  title: string;
  sub: string;
  subject: MarkSubject;
  detail: boolean;
};

/** Entrées séance (hors quick) et activité d'un jour, dans l'ordre du journal. */
export function dayDone(a: { date: string; entries: JournalEntry[]; bundle: Bundle }): DoneLine[] {
  const lines: DoneLine[] = [];
  for (const e of a.entries) {
    if (e.date !== a.date) continue;
    const suffix =
      (e.kind === "seance" || e.kind === "activity") && e.replaces !== undefined
        ? ` · à la place de ${titleOf(a.bundle, e.replaces)}`
        : "";
    if (e.kind === "activity") {
      lines.push({
        id: e.id,
        date: e.date,
        kind: "activity",
        title: e.label,
        sub: `${e.durationMin !== undefined ? `${e.durationMin} min` : "Fait"}${suffix}`,
        subject: { kind: "activity", ...(e.activity !== undefined && { activity: e.activity }) },
        detail: false,
      });
    } else if (e.kind === "seance") {
      const def = a.bundle.seances.find((s) => s.slug === e.seance);
      if (def?.quick) continue;
      const min = Math.round(e.durationSec / 60);
      const base =
        e.status === "declared"
          ? "Faite"
          : e.status === "stopped"
            ? `Arrêtée · ${min} min`
            : `${min} min`;
      lines.push({
        id: e.id,
        date: e.date,
        kind: "seance",
        title: def?.title ?? e.seance,
        sub: `${base}${suffix}`,
        subject: { kind: "seance", ...(def?.type !== undefined && { type: def.type }) },
        detail: e.status !== "declared" && e.steps.length > 0,
      });
    }
  }
  return lines;
}

/** Marque d'un jour : état de la carte ; jour tenu → done ; sujet = carte, sinon 1re entrée faite. */
export function dayMark(a: {
  card: DayCard;
  held: boolean;
  date: string;
  entries: JournalEntry[];
  bundle: Bundle;
}): { mark: Mark; subject: MarkSubject | null } {
  const { card } = a;
  const subject = (): MarkSubject | null =>
    "subject" in card ? cardSubjectToMark(card.subject) : (dayDone(a)[0]?.subject ?? null);
  switch (card.state) {
    case "done":
      return { mark: "done", subject: subject() };
    case "planned":
    case "running":
    case "stopped":
      return { mark: "planned", subject: subject() };
    case "dropped":
    case "moved":
      return { mark: "dropped", subject: subject() };
    case "empty":
      return a.held ? { mark: "done", subject: subject() } : { mark: "none", subject: null };
  }
}

export type CalDay = {
  date: string;
  num: number;
  isToday: boolean;
  past: boolean;
  mark: Mark;
  subject: MarkSubject | null;
};
export type CalWeek = {
  monday: string;
  month: string;
  monthLabel: string | null;
  days: CalDay[];
};

export type CalInput = {
  bundle: Bundle;
  entries: JournalEntry[];
  adjustments: Adjustment[];
  today: string;
  session: Parameters<typeof dayCard>[0]["session"];
};

export function calendarRange(a: { bundle: Bundle; entries: JournalEntry[]; today: string }): {
  from: string;
  to: string;
} {
  const p = a.bundle.programme;
  const currentMonday = mondayOf(a.today);
  const starts = [a.today, ...(p ? [p.start] : []), ...a.entries.map((e) => e.date)];
  const earliest = starts.reduce((x, y) => (y < x ? y : x));
  const from = [mondayOf(earliest), addDays(currentMonday, -84)].reduce((x, y) => (y > x ? y : x));
  const ends = [
    addDays(sundayOf(a.today), 14),
    ...(p ? [sundayOf(addDays(p.start, p.weeks * 7 - 1))] : []),
  ];
  const latest = ends.reduce((x, y) => (y > x ? y : x));
  const to = [latest, addDays(sundayOf(a.today), 84)].reduce((x, y) => (y < x ? y : x));
  return { from, to };
}

/** Carte, jour tenu et marque d'un jour (semaine du programme à cette date, `null` hors programme). */
export function dayCell(a: CalInput, date: string) {
  const p = a.bundle.programme;
  const pw = p ? programmeWeek(p, date) : null;
  const card = dayCard({
    bundle: a.bundle,
    entries: a.entries,
    adjustments: a.adjustments,
    date,
    today: a.today,
    week: pw?.phase === "during" ? pw.week : null,
    session: a.session,
  });
  const held = isHeldDay(date, a.entries, a.bundle);
  return { card, held, ...dayMark({ card, held, date, entries: a.entries, bundle: a.bundle }) };
}

export function calendarWeeks(a: CalInput): CalWeek[] {
  const { from, to } = calendarRange(a);
  const weeks: CalWeek[] = [];
  for (let monday = from; monday <= to; monday = addDays(monday, 7)) {
    const days: CalDay[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(monday, i);
      const { mark, subject } = dayCell(a, date);
      days.push({
        date,
        num: Number(date.slice(8)),
        isToday: date === a.today,
        past: date < a.today,
        mark,
        subject,
      });
    }
    const month = monday.slice(0, 7);
    const monthNum = Number(monday.slice(5, 7));
    const label = monday === from || Number(monday.slice(8)) <= 7;
    weeks.push({
      monday,
      month,
      monthLabel: label ? capitalize(MONTHS_FR[monthNum - 1]!) : null,
      days,
    });
  }
  return weeks;
}

export type CalMonthDay = CalDay & { outside: boolean };
export type CalMonth = {
  /** `AAAA-MM`. */
  month: string;
  /** « Décembre 2026 ». */
  label: string;
  /** Mois voisins dans la plage du calendrier, `null` au bout. */
  prev: string | null;
  next: string | null;
  weeks: { monday: string; days: CalMonthDay[] }[];
};

const shiftMonth = (month: string, by: number): string => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};

/**
 * Un mois du calendrier (lot 14d) : ses semaines entières, du lundi au dimanche ; les jours des
 * mois voisins sont marqués `outside`. Mois demandé hors de la plage (ou mal écrit) : le mois
 * courant. La plage est celle de `calendarRange`, élargie au mois courant.
 */
export function calendarMonth(a: CalInput, asked?: string): CalMonth {
  const { from, to } = calendarRange(a);
  const current = a.today.slice(0, 7);
  const min = from.slice(0, 7) < current ? from.slice(0, 7) : current;
  const max = to.slice(0, 7) > current ? to.slice(0, 7) : current;
  const month =
    asked !== undefined && /^\d{4}-\d{2}$/.test(asked) && asked >= min && asked <= max
      ? asked
      : current;
  const weeks: CalMonth["weeks"] = [];
  const end = addDays(`${shiftMonth(month, 1)}-01`, -1);
  for (let monday = mondayOf(`${month}-01`); monday <= end; monday = addDays(monday, 7)) {
    const days: CalMonthDay[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(monday, i);
      const { mark, subject } = dayCell(a, date);
      days.push({
        date,
        num: Number(date.slice(8)),
        isToday: date === a.today,
        past: date < a.today,
        mark,
        subject,
        outside: date.slice(0, 7) !== month,
      });
    }
    weeks.push({ monday, days });
  }
  return {
    month,
    label: `${capitalize(MONTHS_FR[Number(month.slice(5)) - 1]!)} ${month.slice(0, 4)}`,
    prev: month > min ? shiftMonth(month, -1) : null,
    next: month < max ? shiftMonth(month, 1) : null,
    weeks,
  };
}

export type ListRow = { date: string; title: string; sub: string; subject: MarkSubject | null };

/**
 * Listes du calendrier. Sans `month` (ou au mois courant) : « À venir » = les 13 jours après
 * aujourd'hui, « Fait » = tout le passé de la plage. Mois passé : rien à venir, « Fait » de ce mois
 * seul. Mois à venir : rien de fait, les jours prévus de ce mois.
 */
export function calendarList(
  a: CalInput,
  month?: string,
): {
  upcoming: ListRow[];
  today: ListRow | null;
  done: ListRow[];
} {
  /** Ligne d'un jour si sa marque est `want` (aujourd'hui : toute marque) ; une seule `dayCell`. */
  const row = (date: string, want?: Mark): ListRow | null => {
    const c = dayCell(a, date);
    if (want !== undefined && c.mark !== want) return null;
    if (c.card.state === "empty") {
      const line = c.held ? dayDone({ date, entries: a.entries, bundle: a.bundle })[0] : undefined;
      return line ? { date, title: line.title, sub: line.sub, subject: line.subject } : null;
    }
    const s = "subject" in c.card ? c.card.subject : undefined;
    const title = !s ? "" : s.kind === "seance" ? s.title : s.label;
    return { date, title, sub: cardSummary(c.card), subject: c.subject };
  };
  const rows = (dates: string[], want: Mark): ListRow[] =>
    dates.map((d) => row(d, want)).filter((r): r is ListRow => r !== null);
  const current = a.today.slice(0, 7);
  if (month !== undefined && month !== current) {
    const days: string[] = [];
    const end = addDays(`${shiftMonth(month, 1)}-01`, -1);
    for (let d = `${month}-01`; d <= end; d = addDays(d, 1)) days.push(d);
    return month < current
      ? { upcoming: [], today: null, done: rows(days.reverse(), "done") }
      : { upcoming: rows(days, "planned"), today: null, done: [] };
  }
  const upcoming: string[] = [];
  for (let i = 1; i <= 13; i++) upcoming.push(addDays(a.today, i));
  const { from } = calendarRange(a);
  const done: string[] = [];
  for (let date = addDays(a.today, -1); date >= from; date = addDays(date, -1)) done.push(date);
  return { upcoming: rows(upcoming, "planned"), today: row(a.today), done: rows(done, "done") };
}

export type WeekCap = { held: number; planned: number; extra: number };

/**
 * Cap de la semaine en cours : jours prévus (programme, reports et « Pas aujourd'hui » compris) et,
 * parmi eux, jours tenus ; `extra` = jours tenus sans rien de prévu. Le compte prévu vient du
 * programme, jamais d'un but saisi. `null` quand rien n'est prévu.
 */
export function weekCap(a: CalInput): WeekCap | null {
  const cells = weekDates(a.today).map((date) => dayCell(a, date));
  const isPlanned = (c: (typeof cells)[number]) => c.card.state !== "empty" && c.mark !== "dropped";
  const planned = cells.filter(isPlanned);
  if (planned.length === 0) return null;
  return {
    held: planned.filter((c) => c.mark === "done").length,
    planned: planned.length,
    extra: cells.filter((c) => !isPlanned(c) && c.held).length,
  };
}
