import type { Bundle } from "./bundle.ts";
import { effectiveDose, plannedDose, type Adjustment } from "./dose-view.ts";
import { low, type SeanceEntry, type SkipReason, type StepLog } from "./journal.ts";
import { EQUIPMENT, type Day, type Dose, type Equipment, type Place, type Step } from "./schema.ts";

/** Temps de mise en place avant un tenu, et entre deux tenus sans repos. */
export const PREP_SECONDS = 5;
/** Temps pour changer de côté. */
export const SWITCH_SECONDS = 5;

export type Side = "G" | "D";

export type Segment =
  | { kind: "start" }
  | { kind: "prep"; seconds: number }
  | { kind: "work"; mode: "timer"; seconds: number; set: number; sets: number; side?: Side }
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
  out.push({ kind: "start" }, { kind: "prep", seconds: PREP_SECONDS });
  for (let set = 1; set <= sets; set++) {
    sides.forEach((side, i) => {
      if (i > 0) out.push({ kind: "switch", seconds: SWITCH_SECONDS });
      out.push(withSide({ kind: "work", mode: "timer", seconds, set, sets } as const, side));
    });
    if (set < sets) {
      out.push(
        dose.rest !== undefined
          ? { kind: "rest", seconds: dose.rest }
          : { kind: "prep", seconds: PREP_SECONDS },
      );
    }
  }
  return out;
}

/** `caution` : afficher « Passer à la moindre douleur » ; `phase` : titre de la phase. */
export type PlanStep = {
  step: Step;
  phase: string;
  exo?: Bundle["exos"][number];
  dose?: Dose;
  adjusted: boolean;
  caution: boolean;
  segments: Segment[];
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
}): PlanStep[] {
  const seance = a.bundle.seances.find((s) => s.slug === a.seance);
  if (!seance) return [];
  return seance.phases.flatMap((phase) =>
    phase.steps
      .filter((step) => isStepPlayable(step, a.day))
      .map((step): PlanStep => {
        const adj = a.adjustments.find((x) => x.seance === a.seance && x.step === step.id);
        const { dose, adjusted } = effectiveDose(
          plannedDose(a.bundle, a.seance, step.id, a.week),
          adj,
        );
        const exo =
          step.slug === undefined ? undefined : a.bundle.exos.find((e) => e.slug === step.slug);
        return {
          step,
          phase: phase.title,
          ...(exo ? { exo } : {}),
          ...(dose ? { dose } : {}),
          adjusted,
          caution: step.status === "caution",
          segments: buildSegments(dose),
        };
      }),
  );
}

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
export type PlayerState = {
  stepIndex: number;
  segmentIndex: number;
  timer: Timer | null;
  setsDone: number[];
  skipped: ({ reason: SkipReason; pain?: number } | null)[];
  finished: boolean;
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
  endedAt: number | null;
};

export type PlayerEvent =
  | { type: "tick" | "primary" | "pause" | "resume" | "skipRest" | "finish"; now: number }
  | { type: "skip"; now: number; reason: SkipReason; pain?: number };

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

/** Termine le segment courant à l'instant `at` et entre dans le suivant. */
function advance(plan: PlanStep[], s: PlayerState, at: number): PlayerState {
  const segments = plan[s.stepIndex]!.segments;
  const seg = segments[s.segmentIndex]!;
  const setsDone =
    seg.kind === "work" && seg.side !== "G"
      ? s.setsDone.map((n, i) => (i === s.stepIndex ? seg.set : n))
      : s.setsDone;
  const last = s.segmentIndex + 1 >= segments.length;
  const next = last
    ? { stepIndex: s.stepIndex + 1, segmentIndex: 0 }
    : { stepIndex: s.stepIndex, segmentIndex: s.segmentIndex + 1 };
  return enter(plan, { ...s, ...next, setsDone }, at);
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
  if (s.pausedAt !== null) {
    // « Passer » reste toujours possible : la pause est close, puis le skip normal s'applique.
    if (e.type === "skip" && !isAtEnd(plan, s)) {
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
    case "skip": {
      if (atEnd) return s;
      const mark = e.pain === undefined ? { reason: e.reason } : { reason: e.reason, pain: e.pain };
      const skipped = s.skipped.map((x, i) => (i === s.stepIndex ? mark : x));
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

/** Étape faite : passée à la main jamais ; avant l'étape courante, ou courante avec une série finie. */
function isStepDone(s: PlayerState, i: number): boolean {
  if (s.skipped[i]) return false;
  return i < s.stepIndex || (i === s.stepIndex && (s.setsDone[i] ?? 0) > 0);
}

/**
 * Imprévu en cours de séance : étapes faites sur les étapes du plan (déjà filtré par jour, sans
 * `paused`) ; `pain` = la plus forte douleur des étapes passées, seulement si une a été notée.
 */
export function imprevuProgress(
  plan: PlanStep[],
  s: PlayerState,
): { progress: { done: number; of: number }; pain?: number } {
  const done = plan.filter((_, i) => isStepDone(s, i)).length;
  const pains = s.skipped.flatMap((x) => (x?.pain !== undefined ? [x.pain] : []));
  return {
    progress: { done, of: plan.length },
    ...(pains.length > 0 && { pain: Math.max(...pains) }),
  };
}

/**
 * Entrée de journal. Étapes non atteintes, ou courante sans série finie : `skipped` sans raison.
 * `pain` n'est écrit que s'il a été signalé.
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
    pain: number;
    note: string;
    now: number;
  },
): SeanceEntry {
  const steps = plan.map((p, i): StepLog => {
    const base: StepLog = {
      id: p.step.id,
      ...(p.step.slug !== undefined ? { slug: p.step.slug } : {}),
      label: p.step.label,
      state: "skipped",
      ...(p.dose ? { planned: p.dose } : {}),
      ...(p.adjusted ? { adjusted: true as const } : {}),
    };
    const skip = s.skipped[i];
    if (skip) return { ...base, ...skip };
    if (!isStepDone(s, i)) return base;
    const dose = doneDose(p, s.setsDone[i] ?? 0);
    return { ...base, state: "done", ...(dose ? { done: dose } : {}) };
  });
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
    pain: a.pain,
    note: a.note,
    steps,
  };
}
