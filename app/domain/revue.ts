import type { Bundle } from "./bundle.ts";
import { isHeldDay } from "./held.ts";
import { imprevuLine } from "./imprevu.ts";
import {
  IMPREVU_REASON_TEXT,
  type ImprevuEntry,
  type ImprevuReason,
  type JournalEntry,
} from "./journal.ts";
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
  | { date: string; seance: string; what: "fin"; pain: number }
  | { date: string; seance: string; what: "étape"; label: string; pain: number }
  | { date: string; seance: string; what: "passée"; label: string };

export type Review = {
  period: Period;
  days: number;
  held: number;
  seances: { done: number; light: number };
  activities: number;
  imprevus: ImprevuEntry[];
  reasons: Partial<Record<ImprevuReason, number>>;
  pains: ReviewPain[];
  notes: { date: string; seance: string; note: string }[];
};

/** Douleur de fin au-delà de laquelle une séance n'est plus « propre ». */
const END_PAIN = 3;

/** Faits d'une période, tirés du journal : rien d'interprété, aucune tendance. */
export function buildReview(a: {
  entries: JournalEntry[];
  bundle: Bundle | null;
  period: Period;
}): Review {
  const { from, to } = a.period;
  const dates: string[] = [];
  for (let d = from; d <= to; d = shift(d, 1)) dates.push(d);
  const inside = a.entries
    .filter((e) => e.date >= from && e.date <= to)
    .sort((x, y) => x.date.localeCompare(y.date));

  const r: Review = {
    period: a.period,
    days: dates.length,
    held: dates.filter((d) => isHeldDay(d, a.entries, a.bundle)).length,
    seances: { done: 0, light: 0 },
    activities: 0,
    imprevus: [],
    reasons: {},
    pains: [],
    notes: [],
  };
  for (const e of inside) {
    if (e.kind === "activity") r.activities++;
    else if (e.kind === "imprevu") {
      r.imprevus.push(e);
      if (e.reason !== undefined) r.reasons[e.reason] = (r.reasons[e.reason] ?? 0) + 1;
    } else {
      r.seances.done++;
      if (e.replaces !== undefined) r.seances.light++;
      const at = { date: e.date, seance: e.seance };
      if (e.pain !== undefined && e.pain > END_PAIN)
        r.pains.push({ ...at, what: "fin", pain: e.pain });
      for (const s of e.steps) {
        // Une ligne par étape : « passée pour douleur » l'emporte ; une douleur à 0 n'en est pas une.
        if (s.state === "skipped" && s.reason === "pain") {
          r.pains.push({ ...at, what: "passée", label: s.label });
        } else if (s.pain !== undefined && s.pain > 0) {
          r.pains.push({ ...at, what: "étape", label: s.label, pain: s.pain });
        }
      }
      if (e.note.trim()) r.notes.push({ ...at, note: e.note.trim() });
    }
  }
  return r;
}

const painText = (p: ReviewPain): string =>
  p.what === "fin"
    ? `douleur de fin ${p.pain}/10`
    : p.what === "étape"
      ? `${p.label} : douleur ${p.pain}/10`
      : `${p.label} passée (douleur)`;

/** Texte lu par le coach (`pnpm coach:revue`) : comptes puis listes datées. */
export function reviewText(r: Review, titleOf: (slug: string) => string): string {
  const reasons = Object.entries(r.reasons)
    .map(([k, v]) => `${IMPREVU_REASON_TEXT[k as ImprevuReason]} ×${v}`)
    .join(", ");
  const light =
    r.seances.light > 0 ? ` (dont ${r.seances.light} à la place d'une séance prévue)` : "";
  const lines = [
    `Revue ${r.period.kind} du ${r.period.from} au ${r.period.to} (${r.days} jours)`,
    `Jours tenus : ${r.held} / ${r.days}`,
    `Séances faites : ${r.seances.done}${light}`,
    `Activités cochées : ${r.activities}`,
    `Imprévus : ${r.imprevus.length}${reasons ? ` (${reasons})` : ""}`,
    ...r.imprevus.map((e) => `- ${e.date} ${titleOf(e.seance)} : ${imprevuLine(e, titleOf)}`),
    `Douleurs : ${r.pains.length}`,
    ...r.pains.map((p) => `- ${p.date} ${titleOf(p.seance)} : ${painText(p)}`),
    `Notes : ${r.notes.length}`,
    ...r.notes.map((x) => `- ${x.date} ${titleOf(x.seance)} : « ${x.note} »`),
  ];
  return `${lines.join("\n")}\n`;
}
