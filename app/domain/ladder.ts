/**
 * Échelle des versions d'un exercice (lot 18) : quelles marches montrer, du plus simple au
 * plus dur. Au-delà de six marches, on garde les deux bouts et celles autour de la version courante.
 */
export type LadderRow =
  { kind: "step"; index: number } | { kind: "fold"; from: number; to: number };

const FULL = 6;
const AROUND = 2;

/** `current` : marche courante (0-based) ou `null` (le centre est alors le milieu). */
export function visibleSteps(n: number, current: number | null): LadderRow[] {
  const all = (from: number, to: number): LadderRow[] =>
    Array.from({ length: to - from }, (_, k) => ({ kind: "step", index: from + k }));
  if (n <= FULL) return all(0, n);
  const centre = current ?? Math.floor(n / 2);
  const shown = (i: number) => i === 0 || i === n - 1 || Math.abs(i - centre) <= AROUND;
  const rows: LadderRow[] = [];
  for (let i = 0; i < n; i++) {
    let to = i;
    while (!shown(i) && !shown(to + 1)) to++;
    rows.push(to > i ? { kind: "fold", from: i, to } : { kind: "step", index: i });
    i = to;
  }
  return rows;
}
