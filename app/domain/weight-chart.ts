import type { Objectif } from "./profil.ts";
import type { Repere } from "./reperes.ts";

/** Courbe du poids au studio : le temps à l'échelle, les limites et le but en lignes. */
export type WeightLine = { kg: number; text: string; aim: boolean };
export type WeightPoint = { date: string; kg: number };

const num = (n: number): string => String(n).replace(".", ",");

/** Lignes du test, puis étapes de l'objectif ; la dernière étape est le but. */
export function weightLines(test: Repere | null, goal: Objectif | null): WeightLine[] {
  const lines =
    test && "lignes" in test && test.lignes
      ? test.lignes.map((l) => ({ kg: l.valeur, text: l.libelle, aim: false }))
      : [];
  const steps = goal?.paliers ?? [];
  steps.forEach((kg, i) => {
    const aim = i === steps.length - 1;
    const same = lines.find((l) => l.kg === kg);
    if (same) same.aim = aim;
    else lines.push({ kg, text: `${aim ? "but" : "étape"} ${num(kg)}`, aim });
  });
  return lines.sort((a, b) => b.kg - a.kg);
}

export const CHART = { width: 680, height: 172, left: 30, right: 185, top: 34, bottom: 34 };
/** Largeur d'une date, et d'un poids, sous et sur la courbe. */
const DATE_GAP = 74;
const VALUE_GAP = 40;
const LINE_GAP = 17;

/** Positions dans le repère du dessin ; `points` dans n'importe quel ordre. */
export function weightChart(points: readonly WeightPoint[], lines: readonly WeightLine[]) {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const all = [...sorted.map((p) => p.kg), ...lines.map((l) => l.kg)];
  const low = Math.min(...all);
  const range = Math.max(...all) - low || 1;
  const time = (iso: string) => Date.parse(`${iso}T12:00:00Z`);
  const start = sorted.length ? time(sorted[0]!.date) : 0;
  const days = (sorted.length ? time(sorted.at(-1)!.date) - start : 0) || 1;
  const x = (iso: string) =>
    CHART.left + ((time(iso) - start) / days) * (CHART.width - CHART.left - CHART.right);
  const y = (kg: number) =>
    CHART.height - CHART.bottom - ((kg - low) / range) * (CHART.height - CHART.top - CHART.bottom);
  // De droite à gauche : le dernier point garde toujours son texte.
  let freeValue = Infinity;
  let freeDate = Infinity;
  const dots = sorted
    .map((p) => ({ ...p, x: x(p.date), y: y(p.kg) }))
    .reverse()
    .map((p, i) => {
      const value = freeValue - p.x >= VALUE_GAP;
      const date = freeDate - p.x >= DATE_GAP;
      if (value) freeValue = p.x;
      if (date) freeDate = p.x;
      return { ...p, last: i === 0, showValue: value, showDate: date };
    })
    .reverse();
  let under = -Infinity;
  const marks = [...lines]
    .sort((a, b) => b.kg - a.kg)
    .map((l) => {
      const at = y(l.kg);
      under = Math.max(at, under + LINE_GAP);
      return { ...l, y: at, textY: under };
    });
  return { dots, marks };
}
