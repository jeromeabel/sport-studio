import type { DoseField } from "../../domain/dose-edit";
import type { Dose, Range } from "../../domain/schema";

/** Un chiffre d'une dose, avec son nom pour les boutons − / +. */
export type DoseFieldView = { id: DoseField; name: string; value: string; unit: string };

export const rangeText = (r: Range): string => (typeof r === "number" ? String(r) : r.join("–"));
const seconds = (n: number) =>
  n < 60 ? `${n} s` : n % 60 ? `${Math.floor(n / 60)} min ${n % 60}` : `${n / 60} min`;

/** Ce qui se règle dans une dose : les séries, puis une seule unité. */
export function doseFields(d: Dose | undefined): DoseFieldView[] {
  const out: DoseFieldView[] = [];
  if (d?.sets !== undefined)
    out.push({
      id: "sets",
      name: "séries",
      value: rangeText(d.sets),
      unit: d.sets === 1 ? "série" : "séries",
    });
  if (d?.reps !== undefined)
    out.push({ id: "reps", name: "fois", value: rangeText(d.reps), unit: "fois" });
  else if (d?.hold !== undefined)
    out.push({ id: "hold", name: "secondes", value: rangeText(d.hold), unit: "secondes" });
  else if (d?.duration !== undefined)
    out.push({
      id: "duration",
      name: "durée",
      value: [d.duration].flat().map(seconds).join(" – "),
      unit: d.sets === undefined ? "durée" : "chacune",
    });
  return out;
}
