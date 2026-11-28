import type { Day, DayPlan, Dose, Programme, Seance } from "./schema.ts";

export type ResolvedWeek = {
  week: number;
  block: number;
  days: Partial<Record<Day, DayPlan>>;
  doses: Record<string, Record<string, Dose>>;
  changed: { seance: string; step: string }[];
};

type Doses = Record<string, Record<string, Dose>>;

const baseDoses = (seances: Seance[]): Doses =>
  Object.fromEntries(
    seances.map((s) => [
      s.slug,
      Object.fromEntries(
        s.phases.flatMap((ph) =>
          ph.steps.flatMap((st) => (st.dose ? [[st.id, structuredClone(st.dose)] as const] : [])),
        ),
      ),
    ]),
  );

const stepIds = (seances: Seance[]): Map<string, Set<string>> =>
  new Map(
    seances.map((s) => [s.slug, new Set(s.phases.flatMap((ph) => ph.steps.map((st) => st.id)))]),
  );

/** Base = doses des séances ; bloc k = base + changes des blocs 2..k, dans l'ordre. */
export function resolveSchedule(
  p: Programme,
  seances: Seance[],
): { weeks: ResolvedWeek[]; errors: string[] } {
  const ids = stepIds(seances);
  const errors: string[] = [];
  const weeks: ResolvedWeek[] = [];
  let doses = baseDoses(seances);
  let week = 0;

  p.blocks.forEach((block, i) => {
    const k = i + 1;
    const valid =
      k === 1
        ? []
        : block.changes.filter((c) => {
            if (ids.get(c.seance)?.has(c.step)) return true;
            errors.push(
              `data/programmes/${p.slug}.md : bloc ${k} : étape ${c.seance}/${c.step} introuvable`,
            );
            return false;
          });
    doses = valid.reduce<Doses>(
      (acc, c) => ({ ...acc, [c.seance]: { ...acc[c.seance], [c.step]: structuredClone(c.dose) } }),
      doses,
    );
    const changed = valid.map((c) => ({ seance: c.seance, step: c.step }));
    for (let w = 0; w < block.weeks; w++) {
      week += 1;
      weeks.push({
        week,
        block: k,
        days: structuredClone(block.days),
        doses: structuredClone(doses),
        changed: changed.map((c) => ({ ...c })),
      });
    }
  });
  return { weeks, errors };
}

/** `start + n×7 jours`, en UTC, `AAAA-MM-JJ`. */
export function addWeeks(start: string, n: number): string {
  const [y, m, d] = start.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n * 7)).toISOString().slice(0, 10);
}

const latest = (ps: Programme[]) => ps.reduce((a, b) => (b.start > a.start ? b : a));

/** En cours (le plus récent), sinon le dernier commencé, sinon le plus proche à venir. */
export function pickActiveProgramme(ps: Programme[], today: string): Programme | null {
  const inProgress = ps.filter((p) => p.start <= today && today < addWeeks(p.start, p.weeks));
  if (inProgress.length > 0) return latest(inProgress);
  const started = ps.filter((p) => p.start <= today);
  if (started.length > 0) return latest(started);
  return ps.reduce<Programme | null>((a, b) => (a === null || b.start < a.start ? b : a), null);
}
