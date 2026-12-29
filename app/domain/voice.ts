import { stepName, type PlanStep, type PlayerState, type Segment } from "./player.ts";
import { sideAt, upcoming } from "./player-view.ts";
import { sideLabel } from "./side.ts";
import type { Dose, Range } from "./schema.ts";

/** Ce que dit la voix du lecteur (lot 24) : des phrases courtes, sans abréviation. */

const range = (r: Range): string => (Array.isArray(r) ? `${r[0]} à ${r[1]}` : String(r));
const plural = (r: Range, word: string): string =>
  (Array.isArray(r) ? r[1] : r) > 1 ? `${word}s` : word;
const count = (r: Range, word: string): string => `${range(r)} ${plural(r, word)}`;

/** « 45 secondes », « 1 minute 30 », « 20 à 30 secondes », « 5 à 10 minutes ». */
export function spokenTime(r: Range): string {
  if (Array.isArray(r)) {
    return r.every((n) => n >= 60 && n % 60 === 0)
      ? count([r[0] / 60, r[1] / 60], "minute")
      : count(r, "seconde");
  }
  if (r < 60) return count(r, "seconde");
  const rest = r % 60;
  return `${count(Math.floor(r / 60), "minute")}${rest ? ` ${rest}` : ""}`;
}

/** « 3 séries de 10 répétitions par côté, tenir 5 secondes » ; vide sans rien à compter. */
export function spokenDose(dose: Dose | undefined): string {
  if (!dose) return "";
  const main =
    dose.reps !== undefined
      ? count(dose.reps, "répétition")
      : dose.hold !== undefined
        ? spokenTime(dose.hold)
        : dose.duration !== undefined
          ? spokenTime(dose.duration)
          : "";
  if (!main) return "";
  const many = dose.sets !== undefined && (Array.isArray(dose.sets) || dose.sets > 1);
  const head = `${many ? `${count(dose.sets!, "série")} de ` : ""}${main}`;
  const held =
    dose.reps !== undefined && dose.hold !== undefined ? `, tenir ${spokenTime(dose.hold)}` : "";
  return `${head}${dose.side ? " par côté" : ""}${held}`;
}

/** Abréviations d'un détail écrit, dépliées pour l'oreille : « 3 × 30 s » → « 3 fois 30 secondes ». */
export const unabbreviate = (text: string): string =>
  text
    .replace(/(\d)\s*[–-]\s*(?=\d)/g, "$1 à ")
    .replace(/(\d)\s*×\s*/g, "$1 fois ")
    .replace(/(\d)\s*rép\.?(?![\p{L}])/gu, "$1 répétitions")
    .replace(/(\d)\s*min(?![\p{L}])/gu, "$1 minutes")
    .replace(/(\d)\s*s(?![\p{L}])/gu, "$1 secondes");

/** Sans dose structurée, le détail écrit. */
const doseOf = (p: PlanStep): string => spokenDose(p.dose) || unabbreviate(p.step.detail ?? "");
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const sentences = (parts: string[]): string =>
  parts
    .filter(Boolean)
    .map((s) => `${cap(s.replace(/[.\s]+$/, ""))}.`)
    .join(" ");

/**
 * Ce qui se dit en entrant dans le segment courant ; vide quand il n'y a rien de neuf (la tenue
 * commence : le bip suffit). Nom et dose au début de l'exercice, puis côté, repos et suite.
 */
export function spokenLine(plan: PlanStep[], s: PlayerState): string {
  const p = plan[s.stepIndex];
  const seg = p?.segments[s.segmentIndex];
  if (!p || !seg || s.finished) return "";
  const word = p.exo?.side?.word;

  if (seg.kind === "rest") {
    const rest = `Repos, ${spokenTime(seg.seconds)}`;
    // Entre deux exercices d'un tour, la pause appartient déjà à celui qui vient.
    if (p.round && isOpening(p.segments, s.segmentIndex))
      return sentences([rest, `Ensuite, ${stepName(p)}`, doseOf(p)]);
    const next = upcoming(plan, s);
    if (!next) return sentences([rest]);
    return next.kind === "step"
      ? sentences([rest, `Ensuite, ${stepName(next.step)}`, doseOf(next.step)])
      : sentences([rest, next.text && `Ensuite, ${lower(next.text).replace(" · ", ", ")}`]);
  }

  if (isOpening(p.segments, s.segmentIndex)) {
    const side = sideAt(p.segments, s.segmentIndex);
    return sentences([stepName(p), p.repere ? "" : doseOf(p), side ? sideLabel(side, word) : ""]);
  }
  if (seg.kind === "switch") {
    const next = p.segments.slice(s.segmentIndex).find((g) => g.kind === "work");
    return sentences(["Changer de côté", next?.side ? sideLabel(next.side, word) : ""]);
  }
  // Répétitions côté par côté : pas de temps pour changer, la voix le dit.
  if (seg.kind === "work" && seg.mode === "manual" && seg.side) {
    return p.segments[s.segmentIndex - 1]?.kind === "work"
      ? sentences([sideLabel(seg.side, word)])
      : "";
  }
  return "";
}

const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);

/** Rien d'autre qu'un repos avant ce segment : l'exercice s'ouvre ici. */
const isOpening = (segments: Segment[], index: number): boolean =>
  segments.slice(0, index).every((g) => g.kind === "rest");

export type VoiceLike = { lang: string; localService: boolean };

/**
 * Voix française que l'appareil dit locale (Android écrit `fr_FR`, le bureau `fr-FR`) ; la France
 * d'abord. Une voix en ligne n'est jamais prise : le texte partirait chez un service.
 */
export function pickFrenchVoice<V extends VoiceLike>(voices: readonly V[]): V | null {
  const french = voices.filter((v) => v.localService === true && /^fr([-_]|$)/i.test(v.lang));
  return french.find((v) => /^fr[-_]fr/i.test(v.lang)) ?? french[0] ?? null;
}
