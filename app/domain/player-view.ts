import { doseText } from "./dose-view.ts";
import { low } from "./journal.ts";
import type { PlanStep, PlayerState, Segment, Side } from "./player.ts";
import type { Range } from "./schema.ts";

/** Fond d'écran du lecteur : on sait à 2 m si l'on se prépare, travaille ou récupère. */
export type StateTone = "prep" | "work" | "rest";

export function toneOf(seg: Segment | undefined): StateTone | null {
  if (!seg) return null;
  if (seg.kind === "rest") return "rest";
  if (seg.kind === "work") return "work";
  return "prep"; // start, prep, switch
}

/** Libellé en capitales au-dessus de l'élément géant ; `null` sur un segment manuel. */
export function segmentLabel(seg: Segment | undefined, paused: boolean): string | null {
  if (!seg) return null;
  if (paused && seg.kind !== "start") return "EN PAUSE";
  switch (seg.kind) {
    case "prep":
      return "PRÊT";
    case "switch":
      return "CHANGER DE CÔTÉ";
    case "rest":
      return "REPOS";
    case "work":
      return seg.mode === "timer" ? "TENIR" : null;
    case "start":
      return null;
  }
}

/**
 * Part restante de l'anneau, bornée à [0, 1] : `remaining / seconds`. `null` sur un segment sans
 * durée (manuel, `start`), sur une durée nulle, ou sans décompte.
 */
export function ringFraction(seg: Segment | undefined, remaining: number | null): number | null {
  if (!seg || !("seconds" in seg) || !seg.seconds || remaining === null) return null;
  return Math.min(1, Math.max(0, remaining / seg.seconds));
}

export type TrackCell = "done" | "now" | "todo";

/** Frise des étapes : celles avant `stepIndex` sont faites, `stepIndex` en cours, le reste à faire. */
export function stepTrack(length: number, stepIndex: number): TrackCell[] {
  return Array.from({ length }, (_, i): TrackCell => {
    if (i < stepIndex) return "done";
    if (i === stepIndex) return "now";
    return "todo";
  });
}

/** `45` sous la minute, `1:30` au-delà. */
export function formatClock(sec: number): string {
  if (sec < 60) return String(sec);
  const m = Math.floor(sec / 60);
  return `${m}:${String(sec % 60).padStart(2, "0")}`;
}

export const sideLabel = (side: Side): string => (side === "G" ? "côté gauche" : "côté droit");

/**
 * Côté à montrer : celui du travail en cours, ou du travail qui suit pendant « Démarrer » et la
 * préparation (on sait par quel côté commencer). Rien au repos ni au changement de côté.
 */
export function sideAt(segments: Segment[], index: number): Side | null {
  const seg = segments[index];
  if (!seg) return null;
  if (seg.kind === "work") return seg.side ?? null;
  if (seg.kind !== "start" && seg.kind !== "prep") return null;
  return nextWork(segments, index + 1)?.side ?? null;
}

/** Côté en toutes lettres, lu à 2 m : « Côté gauche », et « puis droit » tant qu'il reste. */
export function sideText(side: Side): { now: string; then: string | null } {
  return side === "G"
    ? { now: "Côté gauche", then: "puis droit" }
    : { now: "Côté droit", then: null };
}

/**
 * Avant « Démarrer » : la durée du tenu à venir, en chiffres de minuteur (« 1:00 »). `null` hors
 * du segment `start` ou sans tenu minuté.
 */
export function startClock(segments: Segment[], index: number): string | null {
  if (segments[index]?.kind !== "start") return null;
  const work = nextWork(segments, index + 1);
  return work?.mode === "timer" ? formatClock(work.seconds) : null;
}

/** Répétitions à afficher en géant (borne basse) et l'intervalle s'il y en a un. */
export function repsView(reps: Range | undefined): { big: string; range: string | null } | null {
  if (reps === undefined) return null;
  return {
    big: String(low(reps)),
    range: Array.isArray(reps) ? `${reps[0]}–${reps[1]}` : null,
  };
}

/** « Série 2 sur 3 » ; rien pour une seule série. */
export function setText(set: number, sets: number): string | null {
  return sets < 2 ? null : `Série ${Math.min(set, sets)} sur ${sets}`;
}

/** Passage (une série, ou un côté d'une série) : fait, en cours ou à faire. */
export type SetState = "done" | "now" | "todo";

/**
 * Les passages de l'étape, un segment chacun. `setsDone` : séries déjà finies (retour sur un
 * exercice fait). Vide pour un seul passage : rien à situer.
 */
export function setTrack(segments: Segment[], index: number, setsDone = 0): SetState[] {
  const works = segments.flatMap((g, i) => (g.kind === "work" ? [{ i, set: g.set }] : []));
  if (works.length < 2) return [];
  const current = works.find((w) => w.i >= index)?.i;
  return works.map((w) =>
    w.i < index || w.set <= setsDone ? "done" : w.i === current ? "now" : "todo",
  );
}

/** En-tête du lecteur : « Corps · 2 / 5 » ; sans titre de phase, « 2 / 5 ». */
export function positionText(phase: string | undefined, stepIndex: number, length: number): string {
  const at = `${stepIndex + 1} / ${length}`;
  return phase ? `${phase} · ${at}` : at;
}

/** Prochain segment de travail de l'étape en cours, à partir de l'index donné. */
function nextWork(segments: Segment[], from: number) {
  for (let i = from; i < segments.length; i++) {
    const g = segments[i]!;
    if (g.kind === "work") return g;
  }
  return undefined;
}

export type Upcoming =
  { kind: "set"; text: string; side?: string } | { kind: "step"; step: PlanStep } | null;

/**
 * Ligne « Ensuite : … » pendant un repos, un prep d'entre deux séries ou un changement de côté :
 * la série suivante de l'étape, sinon l'étape suivante (pour se placer et prendre l'accessoire).
 */
export function upcoming(plan: PlanStep[], s: PlayerState): Upcoming {
  const p = plan[s.stepIndex];
  const seg = p?.segments[s.segmentIndex];
  if (!p || !seg) return null;
  const between =
    seg.kind === "rest" ||
    seg.kind === "switch" ||
    (seg.kind === "prep" && p.segments.slice(0, s.segmentIndex).some((g) => g.kind === "work"));
  if (!between) return null;
  const work = nextWork(p.segments, s.segmentIndex + 1);
  if (work) {
    const parts = [
      ...(work.sets > 1 ? [setText(work.set, work.sets)!] : []),
      ...(work.side ? [sideLabel(work.side)] : []),
    ];
    const text = parts.join(" · ");
    return {
      kind: "set",
      text: text.charAt(0).toUpperCase() + text.slice(1),
      ...(work.side && { side: sideLabel(work.side) }),
    };
  }
  const next = plan[s.stepIndex + 1];
  return next ? { kind: "step", step: next } : null;
}

/**
 * Ce qu'il faut savoir pendant le repos (lot 20) : la dose d'un autre exercice, pour se préparer ;
 * le côté d'une autre série ; rien de plus, le même exercice se refait à la même dose.
 */
export function upcomingDose(next: Upcoming): string {
  if (!next) return "";
  if (next.kind === "set") return next.side ?? "";
  const p = next.step;
  return doseText({
    detail: p.step.detail,
    dose: p.dose,
    base: p.step.dose,
    adjusted: p.adjusted,
  });
}

/** Annonce `aria-live` d'un nouveau segment (« Repos, 60 secondes », « Côté droit »). */
export function announce(step: PlanStep | undefined, seg: Segment | undefined): string {
  if (!step || !seg) return "Séance terminée";
  const secs = (n: number) => `${n} secondes`;
  switch (seg.kind) {
    case "start":
      return step.step.label;
    case "prep":
      return `Prêt, ${secs(seg.seconds)}`;
    case "switch":
      return `Changer de côté, ${secs(seg.seconds)}`;
    case "rest":
      return `Repos, ${secs(seg.seconds)}`;
    case "work": {
      const side = seg.side ? sideLabel(seg.side) : null;
      const head = side ? side.charAt(0).toUpperCase() + side.slice(1) : step.step.label;
      return seg.mode === "timer" ? `${head}, tenir ${secs(seg.seconds)}` : head;
    }
  }
}
