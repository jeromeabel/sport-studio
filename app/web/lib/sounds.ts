/**
 * Sons de l'appli (lot 15) : jamais un bip. Les mêmes mélodies dans trois sonorités au choix :
 * bois (marimba), cloche, doux (souffle grave). Tout est synthétisé : aucun fichier, rien à
 * télécharger, hors ligne par nature.
 */
export type Note = {
  hz: number;
  /** Départ, en secondes après l'appel. */
  at: number;
  /** Durée de l'extinction, en secondes. */
  len: number;
  gain: number;
};

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const A5 = 880;
const C6 = 1046.5;

export const SOUNDS = {
  /** 3 · 2 · 1 : un petit coup sec. */
  tick: [{ hz: E5, at: 0, len: 0.12, gain: 0.35 }],
  /** La tenue commence : deux notes qui montent. */
  start: [
    { hz: E5, at: 0, len: 0.35, gain: 0.45 },
    { hz: A5, at: 0.13, len: 0.6, gain: 0.5 },
  ],
  /** La tenue ou le repos finit : deux notes qui se posent. */
  signal: [
    { hz: A5, at: 0, len: 0.5, gain: 0.5 },
    { hz: E5, at: 0.16, len: 0.9, gain: 0.5 },
  ],
  /** Une case cochée. */
  touch: [{ hz: G5, at: 0, len: 0.3, gain: 0.25 }],
  /** La séance est finie : l'accord s'ouvre. */
  finale: [
    { hz: C5, at: 0, len: 0.9, gain: 0.4 },
    { hz: E5, at: 0.14, len: 0.9, gain: 0.4 },
    { hz: G5, at: 0.28, len: 1, gain: 0.4 },
    { hz: C6, at: 0.46, len: 1.8, gain: 0.45 },
  ],
} satisfies Record<string, Note[]>;

export type SoundName = keyof typeof SOUNDS;

export type SoundFamily = "bois" | "cloche" | "doux";

export const SOUND_FAMILIES: { id: SoundFamily; label: string }[] = [
  { id: "bois", label: "Bois" },
  { id: "cloche", label: "Cloche" },
  { id: "doux", label: "Doux" },
];

type Overtone = { type: OscillatorType; ratio: number; gain: number; maxLen?: number };
type Voice = {
  /** Hauteur par rapport à la note écrite (0,5 = une octave plus bas). */
  pitch: number;
  /** Allonge l'extinction. */
  stretch: number;
  /** Montée du son, en secondes : jamais nulle (pas de clic). */
  attack: number;
  partials: Overtone[];
};

const VOICES: Record<SoundFamily, Voice> = {
  bois: {
    pitch: 1,
    stretch: 1,
    attack: 0.006,
    partials: [
      { type: "triangle", ratio: 1, gain: 1 },
      { type: "sine", ratio: 4, gain: 0.25, maxLen: 0.12 },
    ],
  },
  // Harmoniques inégales : c'est ce qui fait entendre du métal.
  cloche: {
    pitch: 1,
    stretch: 1.6,
    attack: 0.004,
    partials: [
      { type: "sine", ratio: 1, gain: 0.8 },
      { type: "sine", ratio: 2.76, gain: 0.3, maxLen: 0.7 },
      { type: "sine", ratio: 5.4, gain: 0.12, maxLen: 0.25 },
    ],
  },
  doux: {
    pitch: 0.5,
    stretch: 1.4,
    attack: 0.04,
    partials: [
      { type: "sine", ratio: 1, gain: 1.2 },
      { type: "sine", ratio: 2, gain: 0.3 },
    ],
  },
};

/** Une valeur inconnue en mémoire vaut « bois ». */
const voiceOf = (family: string): Voice => VOICES[family as SoundFamily] ?? VOICES.bois;

/** Durée totale d'un son, en secondes. */
export const soundLength = (name: SoundName, family: SoundFamily = "bois"): number =>
  Math.max(...SOUNDS[name].map((n) => n.at + n.len * voiceOf(family).stretch));

function partial(ctx: AudioContext, type: OscillatorType, n: Note, attack: number): void {
  const t = ctx.currentTime + n.at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = n.hz;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(n.gain, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + n.len);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + n.len);
}

export function playSound(ctx: AudioContext, name: SoundName, family: SoundFamily = "bois"): void {
  const v = voiceOf(family);
  for (const n of SOUNDS[name]) {
    const len = n.len * v.stretch;
    for (const p of v.partials) {
      partial(
        ctx,
        p.type,
        {
          at: n.at,
          hz: n.hz * v.pitch * p.ratio,
          len: Math.min(len, p.maxLen ?? len),
          gain: n.gain * p.gain,
        },
        v.attack,
      );
    }
  }
}
