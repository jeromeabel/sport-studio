import type { Bundle } from "./bundle.ts";
import { gestureText, weekCoverage } from "./coverage.ts";
import { entryState } from "./endroit-notes.ts";
import { heldExtraText, heldMonth, heldMonthText, heldWeek, heldWeekText } from "./held.ts";
import { imprevuLine } from "./imprevu.ts";
import { liveEntries, type ImprevuEntry, type JournalEntry } from "./journal.ts";
import { addWeeks } from "./programme.ts";
import { sidesText } from "./reperes.ts";
import { mondayOf } from "./week.ts";

export type PeriodKind = "semaine" | "mois";
export type Period = { kind: PeriodKind; from: string; to: string };

const shift = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const lastOfMonth = (date: string): string => {
  const [y, m] = date.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** `AAAA-MM-JJ` strict et date réelle (pas de 2026-02-31). */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Semaine (lundi → dimanche) ou mois de `date`, jamais au-delà d'aujourd'hui. */
export function reviewPeriod(kind: PeriodKind, date: string, today: string): Period {
  const from = kind === "semaine" ? mondayOf(date) : `${date.slice(0, 8)}01`;
  const end = kind === "semaine" ? shift(from, 6) : lastOfMonth(date);
  return { kind, from, to: end < today ? end : today };
}

export type ReviewPain =
  | { date: string; seance: string; what: "séance"; pain: number }
  | { date: string; seance: string; what: "étape"; label: string; pain: number }
  | { date: string; seance: string; what: "passée"; label: string };

export type Review = {
  period: Period;
  days: number;
  /** Semaine : jours prévus tenus (`planned` null sans prévu, alors tous). Mois : tous les tenus. */
  held: number;
  heldPlanned: number | null;
  heldExtra: number;
  seances: { done: number; light: number; stopped: number; declared: number };
  activities: { done: number; replacing: number };
  imprevus: ImprevuEntry[];
  pains: ReviewPain[];
  releves: { date: string; label: string; text: string }[];
  notes: { date: string; what: string; note: string }[];
  /** Séries prévues par semaine, une ligne par bloc du programme actif présent dans la période. */
  planned: { block: number; text: string }[];
};

/** Douleur de séance au-delà de laquelle on arrête l'exercice. */
const END_PAIN = 3;

function plannedSets(bundle: Bundle | null, { from, to }: Period): Review["planned"] {
  const p = bundle?.programme;
  if (!p) return [];
  const out: Review["planned"] = [];
  for (const w of p.schedule) {
    const monday = addWeeks(p.start, w.week - 1);
    if (monday > to || shift(monday, 6) < from || out.some((x) => x.block === w.block)) continue;
    out.push({ block: w.block, text: gestureText(weekCoverage(w, bundle.seances, bundle.exos)) });
  }
  return out;
}

/** Faits d'une période, tirés du journal : rien d'interprété, aucune tendance. */
export function buildReview(a: {
  entries: JournalEntry[];
  bundle: Bundle | null;
  period: Period;
}): Review {
  const { from, to } = a.period;
  const dates: string[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) dates.push(d);
  const live = liveEntries(a.entries);
  const inside = live
    .filter((e) => e.date >= from && e.date <= to)
    .sort((x, y) => x.date.localeCompare(y.date));
  const held =
    a.period.kind === "semaine"
      ? heldWeek({ bundle: a.bundle, entries: live, date: from, today: to })
      : {
          held: heldMonth({ bundle: a.bundle, entries: live, month: from.slice(0, 7), today: to }),
          planned: null,
          extra: 0,
        };
  const quick = new Set(a.bundle?.seances.filter((s) => s.quick).map((s) => s.slug));

  const r: Review = {
    period: a.period,
    days: dates.length,
    held: held.held,
    heldPlanned: held.planned,
    heldExtra: held.extra,
    seances: { done: 0, light: 0, stopped: 0, declared: 0 },
    activities: { done: 0, replacing: 0 },
    imprevus: [],
    pains: [],
    releves: [],
    notes: [],
    planned: plannedSets(a.bundle, a.period),
  };
  const note = (date: string, what: string, text: string | undefined) => {
    if (text?.trim()) r.notes.push({ date, what, note: text.trim() });
  };
  for (const e of inside) {
    if (e.kind === "activity") {
      r.activities.done++;
      if (e.replaces !== undefined) r.activities.replacing++;
      note(e.date, e.label, e.note);
    } else if (e.kind === "imprevu") {
      r.imprevus.push(e);
      note(e.date, e.seance, e.note);
    } else if (e.kind === "note") {
      note(e.date, "Note du jour", e.text);
    } else if (e.kind === "endroit") {
      note(e.date, e.label, [entryState(e), e.text].filter(Boolean).join(" · "));
    } else if (e.kind === "releve") {
      const repere = a.bundle?.reperes?.find((x) => x.slug === e.repere);
      const text = e.sides && repere ? `${e.text} (${sidesText(repere, e.sides)})` : e.text;
      r.releves.push({ date: e.date, label: e.label, text });
      note(e.date, e.label, e.note);
    } else {
      // Une pause bureau déclarée n'est pas une séance faite.
      if (!(e.status === "declared" && quick.has(e.seance))) {
        r.seances.done++;
        if (e.replaces !== undefined) r.seances.light++;
        if (e.status === "stopped") r.seances.stopped++;
        if (e.status === "declared") r.seances.declared++;
      }
      const at = { date: e.date, seance: e.seance };
      if (e.pain !== undefined && e.pain > END_PAIN)
        r.pains.push({ ...at, what: "séance", pain: e.pain });
      for (const s of e.steps) {
        // Une ligne par étape : « passée pour douleur » (ancien format) l'emporte.
        if (s.state === "skipped" && s.reason === "pain") {
          r.pains.push({ ...at, what: "passée", label: s.label });
        } else if (s.pain !== undefined && s.pain > 0) {
          r.pains.push({ ...at, what: "étape", label: s.label, pain: s.pain });
        }
      }
      note(e.date, e.seance, e.note);
      for (const s of e.steps) note(e.date, `${e.seance} · ${s.label}`, s.note);
    }
  }
  return r;
}

const painText = (p: ReviewPain): string =>
  p.what === "séance"
    ? `douleur de séance ${p.pain}/10`
    : p.what === "étape"
      ? `${p.label} : douleur ${p.pain}/10`
      : `${p.label} passée (douleur)`;

const withParts = (parts: string[]): string => (parts.length ? ` (dont ${parts.join(", ")})` : "");

/** Texte lu par le coach (`pnpm coach:revue`) : comptes puis listes datées. */
export function reviewText(r: Review, titleOf: (slug: string) => string): string {
  const s = r.seances;
  const seances = withParts([
    ...(s.light > 0 ? [`${s.light} à la place d'une séance prévue`] : []),
    ...(s.stopped > 0 ? [`${s.stopped} arrêtée${s.stopped > 1 ? "s" : ""}`] : []),
    ...(s.declared > 0 ? [`${s.declared} déclarée${s.declared > 1 ? "s" : ""} sans détail`] : []),
  ]);
  const activities = withParts(
    r.activities.replacing > 0 ? [`${r.activities.replacing} à la place d'une séance prévue`] : [],
  );
  const week = { held: r.held, planned: r.heldPlanned, extra: r.heldExtra };
  const heldLine =
    r.period.kind === "mois"
      ? heldMonthText(r.held)
      : [heldWeekText(week), heldExtraText(week)].filter(Boolean).join(". ");
  const lines = [
    `Revue ${r.period.kind} du ${r.period.from} au ${r.period.to} (${r.days} jours)`,
    `Jours tenus : ${heldLine}`,
    `Séances faites : ${s.done}${seances}`,
    `Activités : ${r.activities.done}${activities}`,
    `Imprévus : ${r.imprevus.length}`,
    ...r.imprevus.map((e) => `- ${e.date} ${titleOf(e.seance)} : ${imprevuLine(e, titleOf)}`),
    `Douleurs : ${r.pains.length}`,
    ...r.pains.map((p) => `- ${p.date} ${titleOf(p.seance)} : ${painText(p)}`),
    ...(r.releves.length > 0
      ? [
          `Repères relevés : ${r.releves.length}`,
          ...r.releves.map((x) => `- ${x.date} ${x.label} : ${x.text}`),
        ]
      : []),
    ...r.planned.map((x) => `Prévu par semaine, bloc ${x.block} : ${x.text}`),
    `Notes : ${r.notes.length}`,
    ...r.notes.map(
      (x) =>
        `- ${x.date} ${titleOf(x.what.split(" · ")[0]!)}${x.what.includes(" · ") ? ` · ${x.what.split(" · ").slice(1).join(" · ")}` : ""} : « ${x.note} »`,
    ),
  ];
  return `${lines.join("\n")}\n`;
}
