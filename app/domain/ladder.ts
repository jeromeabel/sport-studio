/**
 * Échelle des versions d'un exercice (lot 18) : quelles marches montrer, du plus dur au plus
 * simple. Au-delà de six marches, on garde les deux bouts et celles autour de la version courante.
 */
export type LadderRow =
  { kind: "step"; index: number } | { kind: "fold"; from: number; to: number };

const FULL = 6;
const AROUND = 2;

/** `current` : marche courante (0-based) ou `null` (le centre est alors le milieu). */
export function visibleSteps(n: number, current: number | null): LadderRow[] {
  const rows: LadderRow[] = [];
  if (n <= FULL) {
    for (let i = n - 1; i >= 0; i--) rows.push({ kind: "step", index: i });
    return rows;
  }
  const centre = current ?? Math.floor(n / 2);
  const shown = (i: number) => i === 0 || i === n - 1 || Math.abs(i - centre) <= AROUND;
  let i = n - 1;
  while (i >= 0) {
    if (shown(i)) {
      rows.push({ kind: "step", index: i });
      i--;
      continue;
    }
    let from = i;
    while (from > 0 && !shown(from - 1)) from--;
    if (from === i) rows.push({ kind: "step", index: i });
    else rows.push({ kind: "fold", from, to: i });
    i = from - 1;
  }
  return rows;
}
