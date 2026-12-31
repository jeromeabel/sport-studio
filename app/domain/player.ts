import type { Bundle } from "./bundle.ts";
import {
  effectiveDose,
  pickAdjustment,
  plannedDose,
  plannedRounds,
  type Adjustment,
} from "./dose-view.ts";
import {
  low,
  type Pain,
  type ReleveEntry,
  type SeanceEntry,
  type SkipReason,
  type StepLog,
  type Sides,
} from "./journal.ts";
import type { Repere } from "./reperes.ts";
import type { Side } from "./side.ts";
import {
  EQUIPMENT,
  type Day,
  type Dose,
  type Equipment,
  type Place,
  type Rounds,
  type Step,
} from "./schema.ts";

/** Temps de mise en place avant un tenu, et entre deux tenus sans repos. */
export const PREP_SECONDS = 5;
/** Fin du repos entre deux tenus : le temps de se replacer, pris sur le repos. */
export const RESUME_SECONDS = 10;
/** Temps pour changer de côté. */
export const SWITCH_SECONDS = 5;

export type { Side };

export type Segment =
  | { kind: "start" }
  | { kind: "prep"; seconds: number }
  | {
      kind: "work";
      mode: "timer";
      seconds: number;
      set: number;
      sets: number;
      side?: Side;
      /** Dose en `duration` : on bouge pendant ce temps, on ne tient pas une position. */
      moving?: true;
    }
  | {
      kind: "work";
      mode: "manual";
      label: "Série faite" | "Fait";
      set: number;
      sets: number;
      side?: Side;
    }
  | { kind: "switch"; seconds: number }
  | { kind: "rest"; seconds: number };

const sidesOf = (dose: Dose): (Side | undefined)[] => (dose.side ? ["G", "D"] : [undefined]);
const withSide = <T extends object>(seg: T, side: Side | undefined): T =>
  side === undefined ? seg : { ...seg, side };

/** Repos avant un tenu : ses dernières secondes servent à se placer, jamais moins de `PREP_SECONDS`. */
export function splitRest(seconds: number): { rest: number; place: number } {
  const place = Math.min(RESUME_SECONDS, Math.max(PREP_SECONDS, seconds));
  return { rest: Math.max(0, seconds - place), place };
}

/** Segments du minuteur d'une étape (borne basse des intervalles). */
export function buildSegments(dose: Dose | undefined): Segment[] {
  if (
    !dose ||
    (dose.hold === undefined && dose.reps === undefined && dose.duration === undefined)
  ) {
    return [{ kind: "work", mode: "manual", label: "Fait", set: 1, sets: 1 }];
  }
  const sets = low(dose.sets ?? 1);
  const sides = sidesOf(dose);
  const out: Segment[] = [];
  if (dose.reps !== undefined) {
    for (let set = 1; set <= sets; set++) {
      for (const side of sides) {
        out.push(
          withSide(
            { kind: "work", mode: "manual", label: "Série faite", set, sets } as const,
            side,
          ),
        );
      }
      if (dose.rest !== undefined && set < sets) out.push({ kind: "rest", seconds: dose.rest });
    }
    return out;
  }
  const seconds = low((dose.hold ?? dose.duration)!);
  const moving = dose.hold === undefined ? { moving: true as const } : {};
  out.push({ kind: "start" }, { kind: "prep", seconds: PREP_SECONDS });
  for (let set = 1; set <= sets; set++) {
    sides.forEach((side, i) => {
      if (i > 0) out.push({ kind: "switch", seconds: SWITCH_SECONDS });
      out.push(
        withSide({ kind: "work", mode: "timer", seconds, set, sets, ...moving } as const, side),
      );
    });
    if (set < sets) {
      if (dose.rest !== undefined) {
        const { rest, place } = splitRest(dose.rest);
        if (rest > 0) out.push({ kind: "rest", seconds: rest });
        out.push({ kind: "prep", seconds: place });
      } else out.push({ kind: "prep", seconds: PREP_SECONDS });
    }
  }
  return out;
}

/** Une étape de test n'a qu'un segment manuel, quelle que soit sa dose (le chrono est à l'écran). */
const segmentsOf = (step: Pick<Step, "repere">, dose: Dose | undefined): Segment[] =>
  buildSegments(step.repere === undefined ? dose : undefined);

/** `caution` : afficher « Passer à la moindre douleur » ; `phase` : titre de la phase. */
export type PlanStep = {
  step: Step;
  phase: string;
  exo?: Bundle["exos"][number];
  /** Test visé par l'étape (lot 17b) ; absent si l'étape n'en vise pas ou si le bundle ne l'a plus. */
  repere?: Repere;
  dose?: Dose;
  adjusted: boolean;
  caution: boolean;
  segments: Segment[];
  /** Phase en tours (lot 20) ; `group` : index de la phase. */
  rounds?: Rounds & { group: number };
  /** Passage d'un tour, une fois le plan déroulé (`unrollRounds`) : tour `n` sur `of`, place dans le tour. */
  round?: { n: number; of: number; index: number; size: number };
};

/** Étape jouée ce jour-là : pas `paused`, et `days` absent ou contenant le jour. */
export function isStepPlayable(step: Pick<Step, "status" | "days">, day: Day): boolean {
  return step.status !== "paused" && (step.days === undefined || step.days.includes(day));
}

/**
 * Plan d'une séance pour un jour : ordre de la note, étapes `paused` retirées, `days` filtrés.
 * `week` : semaine déjà bornée par `programmeWeek`, ou `null` sans programme (dose de base).
 */
export function buildPlan(a: {
  bundle: Bundle;
  seance: string;
  day: Day;
  week: number | null;
  adjustments: Adjustment[];
  /** Jour courant : sans lui, les ajustements « Cette fois » sont ignorés. */
  today?: string;
}): PlanStep[] {
  const seance = a.bundle.seances.find((s) => s.slug === a.seance);
  if (!seance) return [];
  return seance.phases.flatMap((phase, group) => {
    const rounds = plannedRounds(a.bundle, a.seance, phase, a.week);
    return phase.steps
      .filter((step) => isStepPlayable(step, a.day))
      .map((step): PlanStep => {
        const adj = pickAdjustment(a.adjustments, a.seance, step.id, a.today);
        const { dose, adjusted } = effectiveDose(
          plannedDose(a.bundle, a.seance, step.id, a.week),
          adj,
        );
        const exo =
          step.slug === undefined ? undefined : a.bundle.exos.find((e) => e.slug === step.slug);
        const repere =
          step.repere === undefined
            ? undefined
            : a.bundle.reperes?.find((r) => r.slug === step.repere);
        return {
          step,
          phase: phase.title,
          ...(exo ? { exo } : {}),
          ...(repere ? { repere } : {}),
          ...(dose ? { dose } : {}),
          adjusted,
          caution: step.status === "caution",
          segments: segmentsOf(step, dose),
          ...(rounds && { rounds: { ...rounds, group } }),
        };
      });
  });
}

/**
 * Plan à jouer : une phase en tours devient un passage par exercice et par tour, qui s'enchaînent
 * seuls (un seul « Démarrer », au premier). La pause précède l'exercice : « Suiv. » et « Préc. »
 * laissent ainsi le temps de se placer. Les séries de la dose ne comptent pas, le tour les remplace.
 */
export function unrollRounds(plan: PlanStep[]): PlanStep[] {
  const out: PlanStep[] = [];
  for (let i = 0; i < plan.length;) {
    const rounds = plan[i]!.rounds;
    if (!rounds) {
      out.push(plan[i++]!);
      continue;
    }
    const group: PlanStep[] = [];
    while (plan[i]?.rounds?.group === rounds.group) group.push(plan[i++]!);
    for (let n = 1; n <= rounds.count; n++) {
      group.forEach((p, index) => {
        const first = n === 1 && index === 0;
        const pause = index === 0 ? rounds.rest : rounds.between;
        const lead: Segment[] = first
          ? [{ kind: "start" }, { kind: "prep", seconds: PREP_SECONDS }]
          : pause > 0
            ? [{ kind: "rest", seconds: pause }]
            : [];
        const once = { ...p.dose, sets: undefined, rest: undefined };
        const work = buildSegments(once).filter((g) => g.kind === "work" || g.kind === "switch");
        out.push({
          ...p,
          segments: [...lead, ...work],
          round: { n, of: rounds.count, index, size: group.length },
        });
      });
    }
  }
  return out;
}

/** Exercices distincts d'un plan déroulé : leurs places dans le plan, dans l'ordre. */
export function stepGroups(plan: PlanStep[]): number[][] {
  const groups = new Map<string, number[]>();
  plan.forEach((p, i) => {
    const at = groups.get(p.step.id);
    if (at) at.push(i);
    else groups.set(p.step.id, [i]);
  });
  return [...groups.values()];
}

/** Rang de l'exercice en cours parmi les exercices distincts (un exercice refait à chaque tour compte une fois). */
export function exerciseAt(
  plan: readonly { step: { id: string } }[],
  stepIndex: number,
): { n: number; of: number } {
  const ids = [...new Set(plan.map((p) => p.step.id))];
  const id = plan[stepIndex]?.step.id;
  return { n: id === undefined ? ids.length : ids.indexOf(id) + 1, of: ids.length };
}

/** Nom affiché d'une étape : son `label`, sinon le libellé du test visé. */
export const stepName = (p: Pick<PlanStep, "step" | "repere">): string =>
  p.step.label || p.repere?.label || "";

/** Première image du test (vignette d'une étape qui le vise). */
export const repereImage = (r: Repere | undefined): string | undefined =>
  r?.images?.find((i): i is string => i !== null);

/** Matériel de la séance : union sans doublon, dans l'ordre de EQUIPMENT. */
export function planEquipment(plan: PlanStep[]): Equipment[] {
  return EQUIPMENT.filter((e) => plan.some((p) => p.exo?.equipment.includes(e)));
}

/** `exterieur` si une étape l'exige, sinon `interieur` si une l'exige, sinon rien. */
export function planPlace(plan: PlanStep[]): Place | undefined {
  const places = plan.map((p) => p.exo?.place);
  if (places.includes("exterieur")) return "exterieur";
  if (places.includes("interieur")) return "interieur";
  return undefined;
}

export type Timer = { endsAt: number } | { remainingMs: number };

/**
 * État du lecteur. `stepIndex === plan.length` : fin de séance atteinte (écran de fin), pas
 * encore `finished`. `pausedAt` / `pausedMs` : pause en cours et pauses cumulées. `endedAt` :
 * instant logique de fin (dernier segment fini, ou `finish`).
 */
/** Note posée sur un exercice pendant la séance (texte, douleur 0–10 facultative). */
export type StepNote = { note?: string; pain?: Pain };

/**
 * Test du bilan : `before` = relevé du même jour qui existait avant le bilan (écrit à la première
 * réponse, jamais changé) ; `value` = dernière réponse, `null` = passé.
 */
export interface TestState {
  before: ReleveEntry | null;
  value: number | null;
  /** Combien de fois / de secondes avec la version choisie (lot 18). */
  amount?: number;
  /** Niveau de chaque côté, pour un test qui se note par côté (lot 20). */
  sides?: Sides;
}

export type PlayerState = {
  stepIndex: number;
  segmentIndex: number;
  timer: Timer | null;
  setsDone: number[];
  /** Séries refaites par étape, en plus des faites ; absent sur un état d'avant le lot 28. */
  redone?: number[];
  /** `{}` : passée (lot 11c, sans raison) ; `reason` / `pain` : états d'avant 11c. */
  skipped: ({ reason?: SkipReason; pain?: number } | null)[];
  /** Absent sur un état enregistré avant le lot 11c. */
  notes?: (StepNote | null)[];
  /** Par id d'étape ; absent sur un état d'avant le lot 17b. */
  tests?: Record<string, TestState>;
  finished: boolean;
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
  endedAt: number | null;
};

export type PlayerEvent =
  | {
      type:
        | "tick"
        | "primary"
        | "pause"
        | "resume"
        | "skipRest"
        | "finish"
        | "previous"
        /** « Refaire » : l'étape repart de son début, les séries faites restent (lot 28). */
        | "restart";
      now: number;
    }
  /** `reason` / `pain` : lecteur d'avant 11c ; « Passer » n'en envoie plus. */
  | { type: "skip"; now: number; reason?: SkipReason; pain?: number }
  | { type: "restDelta"; now: number; seconds: number }
  | { type: "note"; now: number; step: number; note: StepNote }
  /** Réponse à l'étape de test en cours : valeur (faite) ou `null` (passée). */
  | {
      type: "test";
      now: number;
      id: string;
      before: ReleveEntry | null;
      value: number | null;
      amount?: number;
      sides?: Sides;
    };

export function isAtEnd(plan: PlanStep[], s: PlayerState): boolean {
  return s.stepIndex >= plan.length;
}

export function currentSegment(plan: PlanStep[], s: PlayerState): Segment | undefined {
  return plan[s.stepIndex]?.segments[s.segmentIndex];
}

const timed = (seg: Segment): number | null =>
  seg.kind === "start" || (seg.kind === "work" && seg.mode === "manual") ? null : seg.seconds;

/** Entre dans le segment pointé à l'instant `at`. */
function enter(plan: PlanStep[], s: PlayerState, at: number): PlayerState {
  const seg = currentSegment(plan, s);
  if (!seg) return { ...s, timer: null, endedAt: s.endedAt ?? at };
  const seconds = timed(seg);
  return { ...s, timer: seconds === null ? null : { endsAt: at + seconds * 1000 } };
}

/** Toutes les séries de l'étape sont faites : elle le reste quand on revient dessus. */
export function isComplete(plan: PlanStep[], s: PlayerState, i: number): boolean {
  const last = plan[i]?.segments.findLast((g) => g.kind === "work");
  return last?.kind === "work" && (s.setsDone[i] ?? 0) >= last.set;
}

/** Termine le segment courant à l'instant `at` et entre dans le suivant. */
function advance(plan: PlanStep[], s: PlayerState, at: number): PlayerState {
  const segments = plan[s.stepIndex]!.segments;
  const seg = segments[s.segmentIndex]!;
  // Une série finie sur les deux côtés ; déjà faite, elle compte en plus.
  const closed = seg.kind === "work" && seg.side !== "G" ? seg.set : null;
  const again = closed !== null && closed <= (s.setsDone[s.stepIndex] ?? 0);
  const setsDone =
    closed !== null && !again
      ? s.setsDone.map((n, i) => (i === s.stepIndex ? closed : n))
      : s.setsDone;
  const redone = again
    ? plan.map((_, i) => (s.redone?.[i] ?? 0) + (i === s.stepIndex ? 1 : 0))
    : s.redone;
  const last = s.segmentIndex + 1 >= segments.length;
  const next = last
    ? { stepIndex: s.stepIndex + 1, segmentIndex: 0 }
    : { stepIndex: s.stepIndex, segmentIndex: s.segmentIndex + 1 };
  return enter(plan, { ...s, ...next, setsDone, ...(redone && { redone }) }, at);
}

/**
 * Change la dose de l'étape en cours sans perdre les séries faites : reprise sur la série
 * suivante (repos et préparation qui la précèdent compris) ; si la nouvelle dose n'en a plus,
 * l'étape est close. Passé, notes et autres étapes intacts.
 */
export function adjustStep(
  plan: PlanStep[],
  s: PlayerState,
  dose: Dose,
  now: number,
): { plan: PlanStep[]; state: PlayerState } {
  const i = s.stepIndex;
  const cur = plan[i];
  if (!cur) return { plan, state: s };
  const segments = segmentsOf(cur.step, dose);
  const nextPlan = plan.map((p, j) => (j === i ? { ...p, dose, adjusted: true, segments } : p));
  // Séries faites avant l'endroit où l'on est (et non au total : on peut refaire une étape finie).
  const here = cur.segments.slice(s.segmentIndex).find((g) => g.kind === "work");
  const k = here?.kind === "work" ? Math.min(s.setsDone[i] ?? 0, here.set - 1) : 0;
  let at = 0;
  if (k > 0) {
    at = segments.findIndex((g) => g.kind === "work" && g.set === k + 1);
    while (at > 0 && (segments[at - 1]!.kind === "rest" || segments[at - 1]!.kind === "prep")) at--;
  }
  const pos = at < 0 ? { stepIndex: i + 1, segmentIndex: 0 } : { stepIndex: i, segmentIndex: at };
  const pausedMs = s.pausedAt === null ? s.pausedMs : s.pausedMs + (now - s.pausedAt);
  const setsDone = s.setsDone.map((n, j) => (j === i ? k : n));
  const base = { ...s, ...pos, setsDone, pausedAt: null, pausedMs, endedAt: null };
  return { plan: nextPlan, state: enter(nextPlan, base, now) };
}

/**
 * Un tour de plus dans la phase en cours, décidé sur le moment : il s'ajoute après le dernier tour,
 * l'exercice et le minuteur en cours ne bougent pas. Hors d'une phase en tours : rien.
 */
export function addRound(
  plan: PlanStep[],
  s: PlayerState,
): { plan: PlanStep[]; state: PlayerState } {
  const cur = plan[s.stepIndex];
  if (!cur?.round || !cur.rounds) return { plan, state: s };
  const { of, size } = cur.round;
  const { group, rest } = cur.rounds;
  const end = plan.findLastIndex((p) => p.rounds?.group === group) + 1;
  const raised = plan.map((p) =>
    p.round && p.rounds?.group === group ? { ...p, round: { ...p.round, of: of + 1 } } : p,
  );
  const extra = raised.slice(end - size, end).map((p, index): PlanStep => {
    // Après un tour unique, le premier exercice portait « Démarrer » : la pause le remplace.
    const work = p.segments.filter((g) => g.kind === "work" || g.kind === "switch");
    const lead: Segment[] = rest > 0 ? [{ kind: "rest", seconds: rest }] : [];
    return {
      ...p,
      segments: index === 0 ? [...lead, ...work] : p.segments,
      round: { ...p.round!, n: of + 1 },
    };
  });
  const insert = <T>(list: T[], items: T[]): T[] => [
    ...list.slice(0, end),
    ...items,
    ...list.slice(end),
  ];
  return {
    plan: insert(raised, extra),
    state: {
      ...s,
      setsDone: insert(
        s.setsDone,
        extra.map(() => 0),
      ),
      skipped: insert(
        s.skipped,
        extra.map(() => null),
      ),
      ...(s.redone && {
        redone: insert(
          s.redone,
          extra.map(() => 0),
        ),
      }),
      // Même exercice à chaque tour : sa note vaut aussi pour le tour ajouté.
      ...(s.notes && { notes: insert(s.notes, s.notes.slice(end - size, end)) }),
    },
  };
}

function tick(plan: PlanStep[], s: PlayerState, now: number): PlayerState {
  let out = s;
  while (out.timer && "endsAt" in out.timer && now >= out.timer.endsAt) {
    out = advance(plan, out, out.timer.endsAt);
  }
  return out;
}

export function createPlayer(plan: PlanStep[], now: number): PlayerState {
  return enter(
    plan,
    {
      stepIndex: 0,
      segmentIndex: 0,
      timer: null,
      setsDone: plan.map(() => 0),
      skipped: plan.map(() => null),
      notes: plan.map(() => null),
      finished: false,
      startedAt: now,
      pausedAt: null,
      pausedMs: 0,
      endedAt: null,
    },
    now,
  );
}

/**
 * Machine à états pure, horodatée par les événements. En pause, seuls `resume`, `finish` et
 * `skip` agissent (`skip` clôt la pause ; l'étape suivante démarre normalement, par un segment
 * manuel). `tick` ne termine jamais la séance : il s'arrête à un segment manuel ou à la fin.
 * Un événement sans effet renvoie l'état tel quel (même référence).
 */
export function reducePlayer(plan: PlanStep[], s: PlayerState, e: PlayerEvent): PlayerState {
  if (s.finished) return s;
  if (e.type === "finish") {
    const pausedMs = s.pausedAt === null ? s.pausedMs : s.pausedMs + (e.now - s.pausedAt);
    return {
      ...s,
      finished: true,
      timer: null,
      pausedAt: null,
      pausedMs,
      endedAt: s.endedAt ?? e.now,
    };
  }
  if (e.type === "note") {
    if (e.step < 0 || e.step >= plan.length) return s;
    // Même exercice à chaque tour : une seule note.
    const id = plan[e.step]!.step.id;
    const notes = plan.map((p, i) => (p.step.id === id ? e.note : (s.notes?.[i] ?? null)));
    return { ...s, notes };
  }
  if (s.pausedAt !== null) {
    if (e.type === "restDelta" && s.timer && "remainingMs" in s.timer) {
      if (currentSegment(plan, s)?.kind !== "rest") return s;
      const remainingMs = Math.max(0, s.timer.remainingMs + e.seconds * 1000);
      return { ...s, timer: { remainingMs } };
    }
    // « Passer », « Retour » et « Refaire » restent possibles : la pause est close, puis
    // l'événement s'applique normalement.
    if (
      ((e.type === "skip" || e.type === "test") && !isAtEnd(plan, s)) ||
      e.type === "previous" ||
      e.type === "restart"
    ) {
      const unpaused = { ...s, pausedAt: null, pausedMs: s.pausedMs + (e.now - s.pausedAt) };
      return reducePlayer(plan, unpaused, e);
    }
    if (e.type !== "resume") return s;
    const timer =
      s.timer && "remainingMs" in s.timer ? { endsAt: e.now + s.timer.remainingMs } : s.timer;
    return { ...s, timer, pausedAt: null, pausedMs: s.pausedMs + (e.now - s.pausedAt) };
  }
  const atEnd = isAtEnd(plan, s);
  const seg = currentSegment(plan, s);
  switch (e.type) {
    case "tick":
      return tick(plan, s, e.now);
    case "primary":
      if (atEnd) return { ...s, finished: true, endedAt: s.endedAt ?? e.now };
      return s.timer === null ? advance(plan, s, e.now) : s;
    case "skipRest":
      return seg?.kind === "rest" ? advance(plan, s, e.now) : s;
    case "pause": {
      if (atEnd) return s;
      const timer =
        s.timer && "endsAt" in s.timer
          ? { remainingMs: Math.max(0, s.timer.endsAt - e.now) }
          : s.timer;
      return { ...s, timer, pausedAt: e.now };
    }
    case "resume":
      return s;
    case "previous": {
      if (plan.length === 0) return s;
      const to = s.stepIndex === 0 ? 0 : Math.min(s.stepIndex, plan.length) - 1;
      // Un exercice entièrement fait le reste. Un test déjà répondu garde sa réponse (état de
      // l'étape comme relevé) : un arrêt ensuite n'écrit pas « pas fait » à côté d'un relevé resté au journal.
      const clear = (i: number) =>
        (i === to || i === s.stepIndex) &&
        !isComplete(plan, s, i) &&
        s.tests?.[plan[i]?.step.id ?? ""] === undefined;
      return enter(
        plan,
        {
          ...s,
          stepIndex: to,
          segmentIndex: 0,
          setsDone: s.setsDone.map((n, i) => (clear(i) ? 0 : n)),
          skipped: s.skipped.map((x, i) => (clear(i) ? null : x)),
          endedAt: null,
        },
        e.now,
      );
    }
    case "restart": {
      if (atEnd) return s;
      const i = s.stepIndex;
      return enter(
        plan,
        {
          ...s,
          segmentIndex: 0,
          skipped: s.skipped.map((x, k) => (k === i ? null : x)),
        },
        e.now,
      );
    }
    case "restDelta": {
      if (seg?.kind !== "rest" || !s.timer || !("endsAt" in s.timer)) return s;
      const endsAt = s.timer.endsAt + e.seconds * 1000;
      return endsAt <= e.now ? advance(plan, s, e.now) : { ...s, timer: { endsAt } };
    }
    case "test": {
      const p = plan[s.stepIndex];
      if (atEnd || !p || p.step.id !== e.id || p.step.repere === undefined) return s;
      const first = s.tests?.[e.id];
      const tests = {
        ...s.tests,
        [e.id]: {
          before: first ? first.before : e.before,
          value: e.value,
          ...(e.amount !== undefined && { amount: e.amount }),
          ...(e.sides && { sides: e.sides }),
        },
      };
      const i = s.stepIndex;
      const next = {
        ...s,
        tests,
        stepIndex: i + 1,
        segmentIndex: 0,
        setsDone: s.setsDone.map((n, k) => (k === i ? (e.value === null ? 0 : 1) : n)),
        skipped: s.skipped.map((x, k) => (k === i ? (e.value === null ? {} : null) : x)),
      };
      return enter(plan, next, e.now);
    }
    case "skip": {
      if (atEnd) return s;
      const mark = {
        ...(e.reason !== undefined && { reason: e.reason }),
        ...(e.pain !== undefined && { pain: e.pain }),
      };
      const done = isComplete(plan, s, s.stepIndex);
      const skipped = s.skipped.map((x, i) => (i === s.stepIndex && !done ? mark : x));
      return enter(plan, { ...s, skipped, stepIndex: s.stepIndex + 1, segmentIndex: 0 }, e.now);
    }
  }
}

/** Secondes restantes du segment minuté, arrondies au supérieur ; `null` hors minuteur. */
export function remainingSeconds(s: PlayerState, now: number): number | null {
  if (!s.timer) return null;
  const ms = "endsAt" in s.timer ? Math.max(0, s.timer.endsAt - now) : s.timer.remainingMs;
  return Math.ceil(ms / 1000);
}

/**
 * Dose faite : la dose prévue, `sets` remplacé par le nombre de séries finies. Étape finie sans
 * `sets` prévu, ou dose non structurable (« Fait ») : la dose prévue telle quelle.
 */
function doneDose(p: PlanStep, count: number): Dose | undefined {
  if (!p.dose) return undefined;
  const fait = p.segments.some(
    (g) => g.kind === "work" && g.mode === "manual" && g.label === "Fait",
  );
  const complete = count >= low(p.dose.sets ?? 1);
  if (fait || (complete && p.dose.sets === undefined)) return p.dose;
  return { ...p.dose, sets: count };
}

/** Durée active (hors pauses), en secondes arrondies. */
function activeSeconds(s: PlayerState, now: number): number {
  const end = s.endedAt ?? now;
  const paused = s.pausedMs + (s.pausedAt === null ? 0 : end - s.pausedAt);
  return Math.max(0, Math.round((end - s.startedAt - paused) / 1000));
}

/** Étape faite : passée à la main jamais ; avant l'étape courante, ou avec une série finie. */
function isStepDone(s: PlayerState, i: number): boolean {
  if (s.skipped[i]) return false;
  return i < s.stepIndex || (s.setsDone[i] ?? 0) > 0;
}

/** Une série finie, une étape passée ou notée : il y a quelque chose à garder. */
export function hasProgress(s: PlayerState): boolean {
  return (
    s.stepIndex > 0 ||
    s.setsDone.some((n) => n > 0) ||
    s.skipped.some((x) => x !== null) ||
    !!s.notes?.some((n) => !!n)
  );
}

/** Étape atteinte : avant la courante, avec une série finie, ou courante passée ou notée. */
function isReached(s: PlayerState, i: number): boolean {
  return (
    i < s.stepIndex ||
    (s.setsDone[i] ?? 0) > 0 ||
    (i === s.stepIndex && (!!s.skipped[i] || !!s.notes?.[i]))
  );
}

/**
 * Entrée de journal, sans douleur ni note de séance (fin sans écran). Séance menée au bout :
 * étapes non atteintes, ou courante sans série finie, `skipped` sans raison. `stopped` : seules
 * les étapes atteintes sont écrites, `plannedSteps` = nombre d'exercices du plan. Notes d'exercice reportées
 * dans `note` / `pain` de l'étape.
 */
export function toSeanceEntry(
  plan: PlanStep[],
  s: PlayerState,
  a: {
    id: string;
    seance: string;
    date: string;
    programme?: string;
    week?: number;
    /** Séance prévue que celle-ci remplace (imprévu « Séance légère »). */
    replaces?: string;
    now: number;
    /** Séance arrêtée : `status: "stopped"`, étapes atteintes seulement. */
    stopped?: boolean;
  },
): SeanceEntry {
  const withNote = (log: StepLog, i: number): StepLog => {
    const n = s.notes?.[i];
    if (!n) return log;
    return {
      ...log,
      ...(n.note !== undefined && n.note.trim() !== "" && { note: n.note }),
      ...(n.pain !== undefined && { pain: n.pain }),
    };
  };
  const passes = plan.map((p, i): StepLog => {
    const base: StepLog = {
      id: p.step.id,
      ...(p.step.slug !== undefined ? { slug: p.step.slug } : {}),
      ...(p.step.repere !== undefined ? { repere: p.step.repere } : {}),
      label: stepName(p),
      state: "skipped",
      ...(p.dose ? { planned: p.dose } : {}),
      ...(p.adjusted ? { adjusted: true as const } : {}),
    };
    const skip = s.skipped[i];
    if (skip) return withNote({ ...base, ...skip }, i);
    if (!isStepDone(s, i)) return withNote(base, i);
    // Un test fait n'a pas de dose faite : son résultat est un relevé.
    const dose = p.step.repere === undefined ? doneDose(p, s.setsDone[i] ?? 0) : undefined;
    const redone = s.redone?.[i] ?? 0;
    return withNote(
      { ...base, state: "done", ...(dose ? { done: dose } : {}), ...(redone > 0 && { redone }) },
      i,
    );
  });
  // Phase en tours : un seul journal par exercice, les tours faits comptés comme des séries ; un
  // tour ajouté sur le moment compte dans le fait, jamais dans le prévu.
  const groups = stepGroups(plan);
  const merged = (at: number[]): StepLog => {
    const p = plan[at[0]!]!;
    if (!p.round) return passes[at[0]!]!;
    const rounds = at.filter((i) => passes[i]!.state === "done");
    const { redone: _, ...log } = passes[rounds[0] ?? at[0]!]!;
    const redone = rounds.reduce((n, i) => n + (passes[i]!.redone ?? 0), 0);
    return {
      ...log,
      ...(redone > 0 && { redone }),
      ...(p.dose && { planned: { ...p.dose, sets: p.rounds?.count ?? p.round.of } }),
      ...(p.dose && rounds.length > 0 && { done: { ...p.dose, sets: rounds.length } }),
    };
  };
  const steps = groups
    .filter((at) => !a.stopped || at.some((i) => isReached(s, i)))
    .map((at) => merged(at));
  return {
    kind: "seance",
    id: a.id,
    date: a.date,
    startedAt: new Date(s.startedAt).toISOString(),
    seance: a.seance,
    ...(a.programme !== undefined ? { programme: a.programme } : {}),
    ...(a.week !== undefined ? { week: a.week } : {}),
    ...(a.replaces !== undefined ? { replaces: a.replaces } : {}),
    durationSec: activeSeconds(s, a.now),
    note: "",
    steps,
    ...(a.stopped && { status: "stopped" as const, plannedSteps: Math.max(1, groups.length) }),
    updatedAt: new Date(a.now).toISOString(),
  };
}
