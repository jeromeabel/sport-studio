import type { Box } from "./layout-shift.ts";

/** Mesure du studio (lot 22) : ce qui a bougé d'un état à l'autre, ce qui déborde ou se couvre. */
export type StudioStep = {
  combo: string;
  action: string;
  before: Record<string, Box>;
  after: Record<string, Box>;
  /** Boîtes qui ont le droit de bouger (rangées après un ajout). */
  free?: string[];
};
export type Moved = { box: string; dx: number; dy: number; dw: number; dh: number; gone?: true };

const EPS = 0.5;
const seen = (b: Box | undefined): b is Box => b !== undefined && b.w > 0 && b.h > 0;
const round = (n: number) => Math.round(n * 10) / 10;

/** Boîtes présentes avant qui ont bougé, changé de taille ou disparu ; une boîte neuve est permise. */
export function movedBoxes(step: Pick<StudioStep, "before" | "after" | "free">): Moved[] {
  const free = new Set(step.free ?? []);
  return Object.entries(step.before).flatMap(([box, a]): Moved[] => {
    if (free.has(box) || !seen(a)) return [];
    const b = step.after[box];
    if (!seen(b)) return [{ box, dx: 0, dy: 0, dw: 0, dh: 0, gone: true }];
    const d = { dx: b.x - a.x, dy: b.y - a.y, dw: b.w - a.w, dh: b.h - a.h };
    if (Object.values(d).every((v) => Math.abs(v) <= EPS)) return [];
    return [{ box, dx: round(d.dx), dy: round(d.dy), dw: round(d.dw), dh: round(d.dh) }];
  });
}

/** Paires de boîtes qui se couvrent (un bord commun ne compte pas). */
export function overlaps(boxes: Record<string, Box>): [string, string][] {
  const list = Object.entries(boxes).filter(([, b]) => seen(b));
  return list.flatMap(([na, a], i) =>
    list.slice(i + 1).flatMap(([nb, b]): [string, string][] => {
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      return w > EPS && h > EPS ? [[na, nb]] : [];
    }),
  );
}

export type StudioReport = { steps: StudioStep[]; problems: string[] };

export function studioFaults({ steps, problems }: StudioReport): string[] {
  return [
    ...steps.flatMap((s) =>
      movedBoxes(s).map((m) =>
        m.gone
          ? `${s.combo} · ${s.action} · ${m.box} : disparu`
          : `${s.combo} · ${s.action} · ${m.box} : ${m.dx}, ${m.dy} px (taille ${m.dw}, ${m.dh})`,
      ),
    ),
    ...problems,
  ];
}

export function studioReport(r: StudioReport): string {
  const faults = studioFaults(r);
  const combos = new Set(r.steps.map((s) => s.combo));
  return [
    "# Studio : sauts et débordements",
    "",
    `${combos.size} largeurs, ${r.steps.length} actions mesurées, ${faults.length} écart(s).`,
    "",
    ...(faults.length ? faults.map((f) => `- ${f}`) : ["Rien ne bouge, rien ne déborde."]),
    "",
  ].join("\n");
}
