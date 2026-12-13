import type { ConfettiMode, ConfettiPiece } from "./confetti.ts";

/**
 * Mouvement des confettis (lot 15) : chaque composition a le sien, calculé d'avance en images clés.
 * Une fois posées, les plus grandes taches flottent un peu puis s'arrêtent. Pur.
 */

export type Frame = {
  offset: number;
  translate: string;
  scale: string;
  rotate: string;
  opacity: number;
};
export type Flight = { frames: Frame[]; delay: number; duration: number };

type Motion = {
  duration: number;
  /** Retard de la tache la plus loin de son départ (la vague passe), puis part de hasard. */
  wave: number;
  scatter: number;
  /** Avancée 0 → 1 ; peut dépasser 1 pour revenir. */
  ease: (t: number) => number;
  /** Arc du vol (part de la distance) et balancement (px). */
  lift: number;
  sway: number;
  /** Tours sur soi-même, et demi-tours à plat, comme un papier qui se retourne. */
  spin: number;
  flips: number;
};

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const overshoot = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

const MOTIONS: Record<ConfettiMode, Motion> = {
  canons: {
    duration: 1100,
    wave: 120,
    scatter: 260,
    ease: easeOut,
    lift: 0.28,
    sway: 0,
    spin: 0.8,
    flips: 0,
  },
  pluie: {
    duration: 1700,
    wave: 0,
    scatter: 700,
    ease: (t) => 1 - (1 - t) ** 1.7,
    lift: 0,
    sway: 22,
    spin: 0.3,
    flips: 4,
  },
  gerbe: {
    duration: 1000,
    wave: 420,
    scatter: 120,
    ease: easeOut,
    lift: 0.16,
    sway: 0,
    spin: 0.5,
    flips: 0,
  },
  ruban: {
    duration: 1200,
    wave: 600,
    scatter: 80,
    ease: easeOut,
    lift: 0,
    sway: 34,
    spin: 0.25,
    flips: 2,
  },
  eclat: {
    duration: 850,
    wave: 0,
    scatter: 90,
    ease: overshoot,
    lift: 0,
    sway: 0,
    spin: 0.3,
    flips: 0,
  },
};

const STEPS = 16;
const round = (n: number) => Math.round(n * 100) / 100;

/** Le vol d'une tache, de son départ à sa place. `reach` : diagonale de la zone. */
export function confettiFlight(p: ConfettiPiece, mode: ConfettiMode, reach: number): Flight {
  const m = MOTIONS[mode];
  const far = Math.hypot(p.dx, p.dy);
  const turn = p.luck < 0.5 ? -1 : 1;
  const frames = Array.from({ length: STEPS + 1 }, (_, i): Frame => {
    const t = i / STEPS;
    const left = 1 - m.ease(t);
    // Le balancement s'éteint en arrivant.
    const sway = m.sway * turn * Math.sin((t * 1.5 + p.luck) * Math.PI * 2) * (1 - t);
    const lift = m.lift * far * Math.sin(Math.PI * m.ease(t));
    const size = Math.min(1, 0.3 + t * 2.4);
    const flat = m.flips
      ? 1 - (1 - t) * (0.5 - 0.5 * Math.cos(t * m.flips * Math.PI * 2)) * 0.8
      : 1;
    return {
      offset: t,
      translate: `${round(p.dx * left + sway)}px ${round(p.dy * left - lift)}px`,
      scale: `${round(size * flat)} ${round(size)}`,
      rotate: `${round(p.rotate - turn * m.spin * 360 * (1 - t) ** 2)}deg`,
      opacity: Math.min(1, round(t * 6)),
    };
  });
  const wave = m.wave * Math.min(1, far / reach);
  return { frames, delay: Math.round(wave + p.luck * m.scatter), duration: m.duration };
}

/** Flottement d'une grande tache posée : quelques px et degrés, aller-retour. */
export function confettiDrift(p: ConfettiPiece): { transform: string[]; duration: number } | null {
  if (!p.large) return null;
  const turn = p.luck < 0.5 ? -1 : 1;
  return {
    transform: [
      "none",
      `translate(${round(turn * 3)}px, ${round(3 + p.luck * 3)}px) rotate(${turn * 7}deg)`,
    ],
    duration: 1600 + Math.round(p.luck * 900),
  };
}
