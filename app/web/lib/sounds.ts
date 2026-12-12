/**
 * Sons de l'appli (lot 15) : une lame de bois frappée, jamais un bip. Chaque note porte sa
 * fondamentale et une harmonique haute qui s'éteint vite, comme un marimba. Tout est synthétisé :
 * aucun fichier, rien à télécharger, hors ligne par nature.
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

/** Durée totale d'un son, en secondes. */
export const soundLength = (name: SoundName): number =>
  Math.max(...SOUNDS[name].map((n) => n.at + n.len));

function partial(ctx: AudioContext, type: OscillatorType, n: Note): void {
  const t = ctx.currentTime + n.at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = n.hz;
  // Attaque de 6 ms (pas de clic), puis extinction naturelle.
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(n.gain, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + n.len);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + n.len);
}

export function playSound(ctx: AudioContext, name: SoundName): void {
  for (const n of SOUNDS[name]) {
    partial(ctx, "triangle", n);
    partial(ctx, "sine", { ...n, hz: n.hz * 4, len: Math.min(n.len, 0.12), gain: n.gain * 0.25 });
  }
}
