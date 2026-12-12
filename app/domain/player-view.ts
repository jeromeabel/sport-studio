import { doseText, formatDose } from "./dose-view.ts";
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

/** En-tête du lecteur : « Corps · 2 / 5 » ; sans titre de phase, « 2 / 5 ». */
export function positionText(phase: string | undefined, stepIndex: number, length: number): string {
  const at = `${stepIndex + 1} / ${length}`;
  return phase ? `${phase} · ${at}` : at;
}

/**
 * Action du milieu de la rangée « Retour · … · Passer » : « Refaire » quand le bouton plein porte
 * déjà la pause (« Pause », « Reprendre »), « Pause » sinon (« Démarrer », série à la main, repos).
 */
export function middleAction(seg: Segment | undefined, paused: boolean): "pause" | "redo" {
  if (paused || !seg) return "redo";
  if (seg.kind === "start" || seg.kind === "rest") return "pause";
  if (seg.kind === "work" && seg.mode === "manual") return "pause";
  return "redo";
}

/** Prochain segment de travail de l'étape en cours, à partir de l'index donné. */
function nextWork(segments: Segment[], from: number) {
  for (let i = from; i < segments.length; i++) {
    const g = segments[i]!;
    if (g.kind === "work") return g;
  }
  return undefined;
}

export type Upcoming = { kind: "set"; text: string } | { kind: "step"; step: PlanStep } | null;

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
    return { kind: "set", text: text.charAt(0).toUpperCase() + text.slice(1) };
  }
  const next = plan[s.stepIndex + 1];
  return next ? { kind: "step", step: next } : null;
}

/**
 * Dose de la carte « Ensuite » : la mesure d'une série de l'étape en cours (« 30 s », « 8–12
 * rép. »), ou la dose affichée de l'étape suivante.
 */
export function upcomingDose(current: PlanStep, next: Upcoming): string {
  if (!next) return "";
  if (next.kind === "step") {
    const p = next.step;
    return doseText({
      detail: p.step.detail,
      dose: p.dose,
      base: p.step.dose,
      adjusted: p.adjusted,
    });
  }
  const d = current.dose;
  if (!d) return "";
  return formatDose({
    ...(d.reps !== undefined && { reps: d.reps }),
    ...(d.hold !== undefined && { hold: d.hold }),
    ...(d.duration !== undefined && { duration: d.duration }),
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
