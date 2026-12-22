import { addWeeks, resolveSchedule } from "./programme.ts";
import type { Dose, Programme, ProgrammeFrontmatter, Seance } from "./schema.ts";

export type CarryUpdate = { seance: string; step: string; before?: Dose; after: Dose };

export type CarryPlan =
  | { allowed: true; updates: CarryUpdate[]; affected: string[] }
  | { allowed: false; reason: string };

/** `weeks` = somme des semaines des blocs ; les tests des semaines retirées tombent. */
export function withTotalWeeks<P extends ProgrammeFrontmatter>(p: P): P {
  const weeks = p.blocks.reduce((sum, b) => sum + b.weeks, 0);
  const { tests, ...rest } = p;
  const kept = tests?.filter((t) => t.week <= weeks) ?? [];
  return { ...rest, weeks, ...(kept.length > 0 ? { tests: kept } : {}) } as P;
}

const canon = (d: Dose | undefined): string =>
  d === undefined
    ? "undefined"
    : JSON.stringify(Object.fromEntries(Object.entries(d).sort(([a], [b]) => a.localeCompare(b))));

const sameDose = (a: Dose | undefined, b: Dose | undefined) => canon(a) === canon(b);

const baseDose = (seances: Seance[], seance: string, step: string): Dose | undefined =>
  seances
    .find((s) => s.slug === seance)
    ?.phases.flatMap((ph) => ph.steps)
    .find((st) => st.id === step)?.dose;

const usedSeances = (p: Programme): Set<string> =>
  new Set(
    p.blocks.flatMap((b) =>
      Object.values(b.days).flatMap((plan) =>
        (plan?.items ?? []).flatMap((i) => ("seance" in i ? [i.seance] : [])),
      ),
    ),
  );

/** Doses résolues du programme, restreintes aux séances données, sous forme comparable. */
const resolvedFor = (p: Programme, seances: Seance[], slugs: Set<string>): string =>
  JSON.stringify(
    resolveSchedule(p, seances).weeks.map((w) =>
      [...slugs].sort().map((s) => {
        const doses = w.doses[s] ?? {};
        return Object.keys(doses)
          .sort()
          .map((id) => [id, canon(doses[id])]);
      }),
    ),
  );

/** `JJ/MM` d'une date `AAAA-MM-JJ`. */
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Dernier jour du programme (dimanche), `AAAA-MM-JJ`. */
const lastDay = (p: Pick<Programme, "start" | "weeks">): string => {
  const [y, m, d] = addWeeks(p.start, p.weeks).split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
};

/**
 * Raison de refuser le report tant que le programme n'est pas terminé (`today < start + weeks`),
 * `null` sinon. Partagée par le serveur et le studio (bouton grisé d'emblée).
 */
export function carryNotFinished(
  p: Pick<Programme, "start" | "weeks">,
  today: string,
): string | null {
  if (today >= addWeeks(p.start, p.weeks)) return null;
  return `programme en cours jusqu'au ${ddmm(lastDay(p))} : le téléphone sauterait au niveau final`;
}

/**
 * Reporter les niveaux du dernier bloc dans les séances. Permis seulement programme terminé
 * (`today >= start + weeks`), sinon le téléphone sauterait au niveau final.
 */
export function planCarryLevels(
  p: Programme,
  seances: Seance[],
  others: Programme[],
  today: string,
): CarryPlan {
  const notFinished = carryNotFinished(p, today);
  if (notFinished) return { allowed: false, reason: notFinished };
  const final = resolveSchedule(p, seances).weeks.at(-1)?.doses ?? {};
  const targets = new Map<string, { seance: string; step: string }>();
  p.blocks
    .slice(1)
    .forEach((b) =>
      b.changes.forEach((c) =>
        targets.set(`${c.seance}/${c.step}`, { seance: c.seance, step: c.step }),
      ),
    );
  const updates = [...targets.values()].flatMap(({ seance, step }): CarryUpdate[] => {
    const after = final[seance]?.[step];
    if (!after) return [];
    const before = baseDose(seances, seance, step);
    if (sameDose(before, after)) return [];
    return [
      before
        ? { seance, step, before: structuredClone(before), after: structuredClone(after) }
        : { seance, step, after: structuredClone(after) },
    ];
  });

  const touched = new Set(updates.map((u) => u.seance));
  const updated = applyCarry(seances, updates);
  const future = seances.map((s) => updated.find((u) => u.slug === s.slug) ?? s);
  const affected = others
    .filter((o) => o.slug !== p.slug)
    .filter((o) => {
      const slugs = new Set([...usedSeances(o)].filter((s) => touched.has(s)));
      return slugs.size > 0 && resolvedFor(o, seances, slugs) !== resolvedFor(o, future, slugs);
    })
    .map((o) => o.slug);

  return { allowed: true, updates, affected };
}

/** Écrit `after` dans les étapes visées ; rend seulement les séances touchées. */
export function applyCarry(
  seances: Seance[],
  updates: { seance: string; step: string; after: Dose }[],
): Seance[] {
  return seances.flatMap((s) => {
    const mine = updates.filter((u) => u.seance === s.slug);
    if (mine.length === 0) return [];
    return [
      {
        ...s,
        phases: s.phases.map((ph) => ({
          ...ph,
          steps: ph.steps.map((st) => {
            const u = mine.find((x) => x.step === st.id);
            return u ? { ...st, dose: structuredClone(u.after) } : st;
          }),
        })),
      },
    ];
  });
}
