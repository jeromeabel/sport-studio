import { MOVEMENT_LABELS } from "./body.ts";
import { low } from "./journal.ts";
import { phaseRounds, type ResolvedWeek } from "./programme.ts";
import { phaseRole } from "./rules.ts";
import {
  DAYS,
  JOINTS,
  MOVEMENTS,
  MUSCLES,
  type Day,
  type Exercise,
  type Joint,
  type Movement,
  type Muscle,
  type SeanceFrontmatter,
} from "./schema.ts";

/** Place d'un muscle un jour donné ; `souplesse` : étiré ou mobilisé seulement. */
export type MuscleRole = "principal" | "aide" | "souplesse";

export type GestureRow = { movement: Movement; sets: Partial<Record<Day, number>>; total: number };

export type Coverage = {
  /** Tous les gestes, dans l'ordre de la liste ; `total` 0 = rien de prévu. */
  gestures: GestureRow[];
  muscles: { muscle: Muscle; days: Partial<Record<Day, MuscleRole>> }[];
  joints: { joint: Joint; days: Day[] }[];
  /** Étapes de renfo dont l'exercice n'a pas de geste : nommées, pas comptées. */
  unsorted: string[];
};

type CoveredSeance = Pick<SeanceFrontmatter, "phases"> & { slug: string };
type CoveredExercise = Pick<Exercise, "slug" | "type" | "movement" | "muscles" | "joints">;

const RANK: Record<MuscleRole, number> = { souplesse: 0, aide: 1, principal: 2 };

const roleIn = (exo: CoveredExercise, muscle: Muscle): MuscleRole | null => {
  const role = exo.muscles?.principal.includes(muscle)
    ? "principal"
    : exo.muscles?.aide.includes(muscle)
      ? "aide"
      : null;
  return role && (exo.type === "souplesse" || exo.type === "mobilite") ? "souplesse" : role;
};

/**
 * Ce que travaille une semaine résolue, éléments facultatifs compris : séries de renfo par geste,
 * muscles et articulations par jour. Hors compte : échauffement, étapes `paused` ou d'un autre
 * jour, activités et étapes sans exercice. Intervalle de séries : borne basse ; deux côtés = une
 * série ; sans nombre de séries : une. Une lecture des gestes, pas une mesure.
 */
export function weekCoverage(
  week: Pick<ResolvedWeek, "days" | "doses" | "rounds">,
  seances: readonly CoveredSeance[],
  exercises: readonly CoveredExercise[],
): Coverage {
  const seanceOf = new Map(seances.map((s) => [s.slug, s]));
  const exoOf = new Map(exercises.map((e) => [e.slug, e]));
  const worked = DAYS.flatMap((day) =>
    (week.days[day]?.items ?? []).flatMap((item) => {
      if (!("seance" in item)) return [];
      return (seanceOf.get(item.seance)?.phases ?? [])
        .filter((ph) => phaseRole(ph.title) !== "warmup")
        .flatMap((ph) => {
          // Dans une phase à tours, un tour vaut une série : même règle que `seanceLoad`.
          const count = phaseRounds(ph, week.rounds?.[item.seance])?.count;
          return ph.steps.map((st) => ({ st, count }));
        })
        .filter(({ st }) => st.status !== "paused" && (!st.days || st.days.includes(day)))
        .flatMap(({ st, count }) => {
          const exo = st.slug === undefined ? undefined : exoOf.get(st.slug);
          if (!exo) return [];
          const sets = count ?? week.doses[item.seance]?.[st.id]?.sets;
          return [{ day, label: st.label, exo, sets: sets === undefined ? 1 : low(sets) }];
        });
    }),
  );

  return {
    gestures: MOVEMENTS.map((movement) => {
      const sets: GestureRow["sets"] = {};
      let total = 0;
      for (const w of worked) {
        if (w.exo.movement !== movement) continue;
        sets[w.day] = (sets[w.day] ?? 0) + w.sets;
        total += w.sets;
      }
      return { movement, sets, total };
    }),
    muscles: MUSCLES.map((muscle) => {
      const days: Partial<Record<Day, MuscleRole>> = {};
      for (const w of worked) {
        const role = roleIn(w.exo, muscle);
        const known = days[w.day];
        if (role && (!known || RANK[role] > RANK[known])) days[w.day] = role;
      }
      return { muscle, days };
    }),
    joints: JOINTS.map((joint) => ({
      joint,
      days: DAYS.filter((d) => worked.some((w) => w.day === d && w.exo.joints?.includes(joint))),
    })),
    unsorted: [
      ...new Set(
        worked.filter((w) => w.exo.type === "renfo" && !w.exo.movement).map((w) => w.label),
      ),
    ],
  };
}

/** Place la plus forte de chaque muscle sur la semaine ; un muscle absent n'est pas travaillé. */
export function weekRoles(c: Pick<Coverage, "muscles">): Partial<Record<Muscle, MuscleRole>> {
  return Object.fromEntries(
    c.muscles.flatMap(({ muscle, days }) => {
      const best = Object.values(days).sort((a, b) => RANK[b] - RANK[a])[0];
      return best ? [[muscle, best]] : [];
    }),
  );
}

const upperFirst = (s: string): string => s.charAt(0).toLocaleUpperCase("fr") + s.slice(1);

/** Petits gestes : comptés s'ils sont prévus, mais leur absence n'est pas un manque à nommer. */
const MINOR: readonly Movement[] = ["cotes-hanches", "rotation-epaule"];

/** « À zéro : mollets. » et « Sans geste, non comptées : … » ; vide s'il n'y a rien à nommer. */
export function gestureGaps(c: Coverage): string[] {
  const zeros = c.gestures
    .filter((g) => g.total === 0 && !MINOR.includes(g.movement))
    .map((g) => MOVEMENT_LABELS[g.movement].toLowerCase());
  return [
    ...(zeros.length ? [`À zéro : ${zeros.join(", ")}.`] : []),
    ...(c.unsorted.length ? [`Sans geste, non comptées : ${c.unsorted.join(", ")}.`] : []),
  ];
}

/** « Pousser 6 séries, tirer 4. À zéro : mollets. » : un fait, aucune note. */
export function gestureText(c: Coverage): string {
  const counted = c.gestures.filter((g) => g.total > 0);
  if (counted.length === 0 && c.unsorted.length === 0) return "Aucune série de renfo prévue.";
  const parts = counted.map((g, i) => {
    const unit = i > 0 ? "" : g.total > 1 ? " séries" : " série";
    return `${MOVEMENT_LABELS[g.movement].toLowerCase()} ${g.total}${unit}`;
  });
  return [...(parts.length ? [`${upperFirst(parts.join(", "))}.`] : []), ...gestureGaps(c)].join(
    " ",
  );
}

export type SeanceLoad = {
  /** Gestes présents, du plus au moins de séries. */
  gestures: { movement: Movement; sets: number; exercises: string[] }[];
  roles: Partial<Record<Muscle, MuscleRole>>;
  /** Exercices posés deux fois hors échauffement. */
  twice: string[];
  /** Étapes de renfo sans geste connu : nommées, pas comptées. */
  unsorted: string[];
};
type NamedExercise = CoveredExercise & Pick<Exercise, "name">;

/** Ce que travaille une séance seule, avec les mêmes règles que la semaine. */
export function seanceLoad(
  seance: Pick<SeanceFrontmatter, "phases">,
  exercises: readonly NamedExercise[],
): SeanceLoad {
  const exoOf = new Map(exercises.map((e) => [e.slug, e]));
  const worked = seance.phases
    .filter((ph) => phaseRole(ph.title) !== "warmup")
    .flatMap((ph) =>
      ph.steps.flatMap((st) => {
        const exo = st.slug === undefined ? undefined : exoOf.get(st.slug);
        if (!exo || st.status === "paused") return [];
        const sets = ph.rounds?.count ?? st.dose?.sets;
        return [{ exo, sets: sets === undefined ? 1 : low(sets), days: st.days }];
      }),
    );
  const names = (list: typeof worked) => [...new Set(list.map((w) => w.exo.name))];
  const roles: SeanceLoad["roles"] = {};
  for (const { exo } of worked) {
    for (const muscle of MUSCLES) {
      const role = roleIn(exo, muscle);
      const known = roles[muscle];
      if (role && (!known || RANK[role] > RANK[known])) roles[muscle] = role;
    }
  }
  return {
    gestures: MOVEMENTS.flatMap((movement) => {
      const same = worked.filter((w) => w.exo.movement === movement);
      const sets = same.reduce((n, w) => n + w.sets, 0);
      return same.length ? [{ movement, sets, exercises: names(same) }] : [];
    }).sort((a, b) => b.sets - a.sets),
    roles,
    // Deux fois à des jours différents : ce n'est pas une répétition.
    twice: names(
      worked.filter((w, i) =>
        worked.some(
          (o, j) =>
            j < i &&
            o.exo.slug === w.exo.slug &&
            (!o.days || !w.days || o.days.some((d) => w.days!.includes(d))),
        ),
      ),
    ),
    unsorted: names(worked.filter((w) => w.exo.type === "renfo" && !w.exo.movement)),
  };
}

export type SeanceInWeek = {
  /** Gestes que cette séance est seule à travailler dans la semaine. */
  alone: Movement[];
  /** Gestes travaillés aussi par d'autres séances de la semaine. */
  shared: { movement: Movement; seances: string[] }[];
  /** Gestes que rien ne travaille cette semaine, petits gestes exceptés. */
  missing: Movement[];
};

/** La séance face aux autres séances de la semaine : ce qu'elle répète, ce qu'elle complète. */
export function seanceInWeek(
  load: Pick<SeanceLoad, "gestures">,
  others: readonly { title: string; phases: SeanceFrontmatter["phases"] }[],
  exercises: readonly NamedExercise[],
): SeanceInWeek {
  const loads = others.map((s) => ({ title: s.title, load: seanceLoad(s, exercises) }));
  const elsewhere = (m: Movement) =>
    loads.filter((o) => o.load.gestures.some((g) => g.movement === m)).map((o) => o.title);
  const own = load.gestures.map((g) => g.movement);
  return {
    alone: own.filter((m) => elsewhere(m).length === 0),
    shared: own.flatMap((movement) => {
      const seances = elsewhere(movement);
      return seances.length ? [{ movement, seances }] : [];
    }),
    missing: MOVEMENTS.filter(
      (m) => !MINOR.includes(m) && !own.includes(m) && elsewhere(m).length === 0,
    ),
  };
}

/** « Pousser 6 séries, tirer 4 » ; vide sans geste de renfo. */
export function loadText(load: Pick<SeanceLoad, "gestures">): string {
  return upperFirst(
    load.gestures
      .map(
        (g, i) =>
          `${MOVEMENT_LABELS[g.movement].toLowerCase()} ${g.sets}${i > 0 ? "" : g.sets > 1 ? " séries" : " série"}`,
      )
      .join(", "),
  );
}
