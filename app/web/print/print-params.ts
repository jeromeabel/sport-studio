import type { Day } from "../../domain/schema";

/** Semaine demandée (`?semaine=`) : entier dans `1..weeks`, sinon `fallback` ; sans programme, `null`. */
export function parseWeek(
  raw: unknown,
  weeks: number | null,
  fallback: number | null,
): number | null {
  if (weeks === null) return null;
  const n = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : NaN;
  return n >= 1 && n <= weeks ? n : fallback;
}

/** Mois demandé (`AAAA-MM`) : présent dans `months`, sinon mois de `today`, sinon le premier. */
export function parseMonth(raw: unknown, months: string[], today: string): string | null {
  if (typeof raw === "string" && months.includes(raw)) return raw;
  const current = today.slice(0, 7);
  return months.includes(current) ? current : (months[0] ?? null);
}

/** Jour demandé (`:jour`) : présent dans `days`, sinon `null` (= toutes les fiches). */
export function parseDay(raw: unknown, days: Day[]): Day | null {
  return typeof raw === "string" && (days as string[]).includes(raw) ? (raw as Day) : null;
}

/** Séance demandée (`?seance=`) : chaîne non vide, sinon `null` (= toutes les fiches). */
export function parseSeance(raw: unknown): string | null {
  return typeof raw === "string" && raw !== "" ? raw : null;
}
