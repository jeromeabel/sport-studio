import type { Bundle } from "../domain/bundle";
import { buildPlan, createPlayer, unrollRounds, type PlanStep } from "../domain/player";
import type { Day } from "../domain/schema";
import type { SportDb } from "../web/db";

/** Séance en cours écrite comme le fait « Commencer » (le lecteur n'en crée jamais). */
export async function seedSession(
  db: SportDb,
  a: {
    bundle: Bundle;
    seance: string;
    day: Day;
    date: string;
    now?: number;
    replaces?: string;
    /** Partie 2 du bilan de départ : plan fourni, session marquée `depart`. */
    depart?: PlanStep[];
  },
): Promise<void> {
  const now = a.now ?? Date.now();
  const plan =
    a.depart ??
    unrollRounds(
      buildPlan({
        bundle: a.bundle,
        seance: a.seance,
        day: a.day,
        week: null,
        adjustments: [],
      }),
    );
  await db.session.put({
    id: "current",
    seance: a.seance,
    date: a.date,
    week: null,
    plan,
    state: createPlayer(plan, now),
    lastSeenAt: now,
    ...(a.replaces !== undefined && { replaces: a.replaces }),
    ...(a.depart && { depart: true as const }),
  });
}
