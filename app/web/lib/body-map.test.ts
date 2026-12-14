import { expect, test } from "vitest";
import { MUSCLES } from "../../domain/schema";
import { BACK, FRONT, mapLabels } from "./body-map";

test("chaque muscle de la liste est nommé une fois et une seule", () => {
  const named = [...FRONT, ...BACK].filter((p) => p.anchor).map((p) => p.muscle);
  expect(named.toSorted()).toEqual([...MUSCLES].toSorted());
});

test("noms : seulement les muscles travaillés, de haut en bas, sans se toucher", () => {
  const roles = { ventre: "aide", poitrine: "principal", epaules: "aide" } as const;
  const labels = mapLabels(FRONT, roles, "left", 34);
  expect(labels.map((l) => l.text)).toEqual(["épaules", "poitrine", "ventre"]);
  expect(labels[1]!.textY - labels[0]!.textY).toBe(34);
  expect(labels[1]!.role).toBe("principal");
});

test("toute la face travaillée : les noms restent dans le dessin", () => {
  const all = Object.fromEntries(MUSCLES.map((m) => [m, "aide" as const]));
  for (const [parts, side] of [
    [FRONT, "left"],
    [BACK, "right"],
  ] as const)
    expect(mapLabels(parts, all, side, 34).at(-1)!.textY).toBeLessThan(400);
});
