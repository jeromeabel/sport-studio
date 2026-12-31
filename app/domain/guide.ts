import { cueParts, type CueWord } from "./cue.ts";
import type { Dose, Range } from "./schema.ts";

/**
 * Fiche ⓘ du lecteur (lot 28) : les consignes rangées par moment. On se place, on bouge, on vérifie.
 * `other` : consignes d'une ancienne note, sans mot du cadre.
 */
export type Guide = {
  place: string[];
  move: string[];
  check: { word: CueWord; text: string }[];
  other: string[];
};

const capital = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** « écartés comme les hanches » : la suite du mot, lue d'un trait (« Pieds écartés… »). */
const FOLLOWS =
  /^(écart|tendu|joint|levé|allong|serré|posé|immobile|décoll|décal|croisé|plié|fléchi|parall|à |au |sur |en |vers |très |presque |sous |devant |derrière |contre )/;
/** « genoux pliés » : la phrase nomme déjà ce qui se place. */
const NAMED = /^(genou|talon|pointe|pied|orteil|gros orteil|jambe|appui|hanche)/;

function placed(word: CueWord, text: string): string {
  const t = text.toLowerCase();
  if (FOLLOWS.test(t)) return `${word} ${text}`;
  return NAMED.test(t) ? capital(text) : `${word} : ${text}`;
}

export function guideOf(cues: string[]): Guide {
  const guide: Guide = { place: [], move: [], check: [], other: [] };
  for (const cue of cues) {
    const { word, text } = cueParts(cue);
    if (word === null) guide.other.push(cue);
    else if (word === "Départ") guide.place.push(capital(text));
    else if (word === "Pieds" || word === "Jambes") guide.place.push(placed(word, text));
    else if (word === "Geste") guide.move.push(capital(text));
    else guide.check.push({ word, text: capital(text) });
  }
  return guide;
}

export type Gesture = { label: string; text: string; images: string[] };

const NUMBERED = /^\d+\.\s+(.+?)\s:\s(.+)$/;

/**
 * Exercice fait de plusieurs gestes (« 1. Balancier : … » dans les variantes) : chaque geste avec
 * les images qui portent son nom, dans l'ordre (départ, puis arrivée). Sans image à ce nom, la
 * ligne reste une variante.
 */
export function gesturesOf(
  variants: string[],
  postures: { image: string; label?: string }[],
): { gestures: Gesture[]; variants: string[] } {
  const gestures: Gesture[] = [];
  const others: string[] = [];
  for (const line of variants) {
    const [, label, text] = NUMBERED.exec(line) ?? [];
    const images = postures.filter((p) => p.label === label).map((p) => p.image);
    if (label && text && images.length) gestures.push({ label, text: capital(text), images });
    else others.push(line);
  }
  return { gestures, variants: others };
}

export type DosePart = { kind: "sets" | "reps" | "time" | "rest" | "side"; text: string };

const range = (r: Range, unit: (n: number) => string): string =>
  Array.isArray(r) ? `${r[0]} à ${unit(r[1])}` : unit(r);
const seconds = (n: number): string => {
  if (n < 60) return `${n} s`;
  const rest = n % 60;
  return `${Math.floor(n / 60)} min${rest ? ` ${rest}` : ""}`;
};

/** La dose en morceaux, un par icône : « 3 séries », « 10 fois », « 45 s de repos ». */
export function doseParts(dose: Dose | undefined): DosePart[] {
  if (!dose) return [];
  const { sets, reps, hold, duration, rest, side } = dose;
  const parts: DosePart[] = [];
  if (sets !== undefined && sets !== 1)
    parts.push({ kind: "sets", text: range(sets, (n) => `${n} séries`) });
  if (reps !== undefined) parts.push({ kind: "reps", text: range(reps, (n) => `${n} fois`) });
  if (hold !== undefined) parts.push({ kind: "time", text: range(hold, seconds) });
  if (duration !== undefined) parts.push({ kind: "time", text: range(duration, seconds) });
  if (side) parts.push({ kind: "side", text: "de chaque côté" });
  if (rest !== undefined) parts.push({ kind: "rest", text: `${seconds(rest)} de repos` });
  return parts;
}

/**
 * Le détail de l'étape sans la dose, déjà en icônes : « genou au sol · 30 s / côté » → « genou au
 * sol » ; « 1 min, sans sauter » → « sans sauter ». Sans dose structurée, le détail entier est la seule consigne de dose : il reste.
 */
export function extraDetail(detail: string | undefined, dose: Dose | undefined): string {
  if (!detail) return "";
  if (!doseParts(dose).length) return capital(detail);
  const kept = detail
    .split(" · ")
    .map((p) =>
      p
        .split(", ")
        .filter((part) => !/\d/.test(part))
        .join(", "),
    )
    .filter(Boolean)
    .join(" · ");
  return capital(kept);
}
