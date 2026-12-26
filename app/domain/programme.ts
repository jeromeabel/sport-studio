import type { Day, DayPlan, Dose, Programme, Rounds, Seance, Step } from "./schema.ts";

export type ResolvedWeek = {
  week: number;
  block: number;
  days: Partial<Record<Day, DayPlan>>;
  doses: Record<string, Record<string, Dose>>;
  changed: { seance: string; step: string }[];
  /** Tours fixés par le plan (séance → étape → tours) ; absent si aucun n'est changé. */
  rounds?: Record<string, Record<string, number>>;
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

/** Base = doses des séances ; bloc k = base + changes et tours des blocs 1..k, dans l'ordre. */
export function resolveSchedule(
  p: Programme,
  seances: Seance[],
): { weeks: ResolvedWeek[]; errors: string[] } {
  const ids = stepIds(seances);
  const errors: string[] = [];
  const weeks: ResolvedWeek[] = [];
  let doses = baseDoses(seances);
  let rounds: Record<string, Record<string, number>> = {};
  let week = 0;

  p.blocks.forEach((block, i) => {
    const k = i + 1;
    const known = (c: { seance: string; step: string }): boolean => {
      if (ids.get(c.seance)?.has(c.step)) return true;
      errors.push(
        `data/programmes/${p.slug}.md : bloc ${k} : étape ${c.seance}/${c.step} introuvable`,
      );
      return false;
    };
    const valid = block.changes.filter(known);
    rounds = (block.rounds ?? [])
      .filter(known)
      .reduce(
        (acc, r) => ({ ...acc, [r.seance]: { ...acc[r.seance], [r.step]: r.count } }),
        rounds,
      );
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
        ...(Object.keys(rounds).length > 0 && { rounds: structuredClone(rounds) }),
      });
    }
  });
  return { weeks, errors };
}

/** Tours d'une phase, ceux de la semaine d'abord ; `undefined` : phase sans tours. */
export function phaseRounds(
  phase: { rounds?: Rounds; steps: Pick<Step, "id">[] },
  planned: Record<string, number> | undefined,
): Rounds | undefined {
  if (!phase.rounds) return undefined;
  const count = phase.steps.map((st) => planned?.[st.id]).find((n) => n !== undefined);
  return count === undefined ? phase.rounds : { ...phase.rounds, count };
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
