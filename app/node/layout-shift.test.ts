import { expect, test } from "vitest";
import {
  shiftReport,
  shiftRows,
  shiftViolations,
  stateKey,
  type Box,
  type ShiftSample,
} from "./layout-shift";

const box = (y = 0, extra: Partial<Box> = {}): Box => ({ x: 0, y, w: 100, h: 50, ...extra });
const sample = (state: string, boxes: Record<string, Box>, combo = "360x640"): ShiftSample => ({
  combo,
  parcours: "lecteur",
  state,
  boxes,
});

test("stateKey", () => {
  expect(stateKey({ posture: true, vignettes: 0, chiffre: "reps", repos: false, cote: "G" })).toBe(
    "posture · reps · côté G",
  );
  expect(
    stateKey({ posture: false, vignettes: 0, chiffre: "minuteur", repos: true, cote: null }),
  ).toBe("sans posture · minuteur · repos");
  expect(
    stateKey({ posture: true, vignettes: 4, chiffre: "mesure", repos: false, cote: null }),
  ).toBe("4 vignettes · mesure");
});

test("boîtes identiques : aucun écart", () => {
  const rows = shiftRows([sample("a", { bouton: box(500) }), sample("b", { bouton: box(500) })]);
  expect(rows).toEqual([
    expect.objectContaining({
      element: "bouton",
      states: 2,
      dx: 0,
      dy: 0,
      dw: 0,
      dh: 0,
      worst: null,
      absentIn: [],
    }),
  ]);
});

test("le bouton descend de 12 px dans un état", () => {
  const [row] = shiftRows([sample("a", { bouton: box(500) }), sample("b", { bouton: box(512.4) })]);
  expect(row).toMatchObject({ dy: 12, worst: "b" });
});

test("zone absente ou de taille nulle : listée, pas comptée", () => {
  const rows = shiftRows([
    sample("a", { image: box(80), bouton: box(500) }),
    sample("b", { bouton: box(500) }),
    sample("c", { image: box(80, { h: 0 }), bouton: box(500) }),
  ]);
  expect(rows.find((r) => r.element === "image")).toMatchObject({
    states: 1,
    absentIn: ["b", "c"],
    dy: 0,
  });
});

test("zone cachée (largeur 0) : absente", () => {
  const rows = shiftRows([
    sample("a", { pastilles: box(80) }),
    sample("b", { pastilles: box(80, { w: 0 }) }),
  ]);
  expect(rows[0]).toMatchObject({ states: 1, absentIn: ["b"] });
});

test("police du chiffre qui change", () => {
  const [row] = shiftRows([
    sample("a", { chiffre: box(300, { font: 96 }) }),
    sample("b", { chiffre: box(300, { font: 72.2 }) }),
  ]);
  expect(row.fonts).toEqual([72, 96]);
});

test("deux formats ne sont jamais comparés", () => {
  const rows = shiftRows([
    sample("a", { bouton: box(500) }, "360x640"),
    sample("a", { bouton: box(800) }, "412x915"),
  ]);
  expect(rows.map((r) => r.dy)).toEqual([0, 0]);
});

test("doublon d'état : le premier gagne", () => {
  const [row] = shiftRows([sample("a", { bouton: box(500) }), sample("a", { bouton: box(600) })]);
  expect(row).toMatchObject({ states: 1, dy: 0 });
});

test("rapport : écarts d'abord, états relevés, parcours non mesurés", () => {
  const md = shiftReport(
    [
      sample("a", { bouton: box(500), nom: box(100) }),
      sample("b", { bouton: box(512), nom: box(100) }),
    ],
    ["test (360x640) : délai dépassé"],
  );
  expect(md).toContain("| 360x640 | lecteur | bouton | 2 | 0 | 12 | 0 | 0 |");
  expect(md.indexOf("| bouton |")).toBeLessThan(md.indexOf("| nom |"));
  expect(md).toContain("## États relevés");
  expect(md).toContain("## Non mesuré");
  expect(md).toContain("délai dépassé");
});

test("rapport : une police changeante passe avant une ligne sans écart", () => {
  const md = shiftReport(
    [
      sample("a", { nom: box(100), chiffre: box(300, { font: 96 }) }),
      sample("b", { nom: box(100), chiffre: box(300, { font: 72 }) }),
    ],
    [],
  );
  expect(md.indexOf("| chiffre |")).toBeLessThan(md.indexOf("| nom |"));
});

test("shiftViolations : liste les zones qui bougent", () => {
  const v = shiftViolations([
    sample("a", { bouton: box(500), chiffre: box(100, { font: 96 }), autre: box(0) }),
    sample("b", { bouton: box(512), chiffre: box(100, { font: 64 }), autre: box(40) }),
  ]);
  expect(v.map((r) => r.element)).toEqual(["chiffre", "bouton"]);
});

test("shiftViolations : la place vide sous le nom ne compte pas, le nom qui bouge oui", () => {
  const nom = (y: number, h: number): Record<string, Box> => ({ nom: { x: 16, y, w: 328, h } });
  expect(shiftViolations([sample("a", nom(290, 60)), sample("b", nom(290, 30))])).toEqual([]);
  expect(shiftViolations([sample("a", nom(290, 60)), sample("b", nom(260, 60))]).length).toBe(1);
});

test("shiftViolations : hors lecteur, seuls bouton et chiffre comptent", () => {
  const other = (state: string, boxes: Record<string, Box>): ShiftSample => ({
    ...sample(state, boxes),
    parcours: "depart",
  });
  const v = shiftViolations([
    other("a", { image: box(80), nom: box(100), bouton: box(500), chiffre: box(300) }),
    other("b", { image: box(120), nom: box(130), bouton: box(512), chiffre: box(300) }),
  ]);
  expect(v.map((r) => r.element)).toEqual(["bouton"]);
});

test("shiftViolations : hors lecteur, des types d'écran différents ne se comparent pas", () => {
  const other = (state: string, bouton: Box): ShiftSample => ({
    ...sample(state, { bouton }),
    parcours: "test",
  });
  expect(
    shiftViolations([other("4 vignettes", box(500)), other("sans posture · chrono", box(560))]),
  ).toEqual([]);
  expect(
    shiftViolations([other("2 vignettes", box(500)), other("4 vignettes", box(540))]).length,
  ).toBe(1);
});

test("shiftViolations : rien si tout est fixe ou si la zone n'est pas suivie", () => {
  expect(
    shiftViolations([
      sample("a", { bouton: box(500), x: box(0) }),
      sample("b", { bouton: box(500), x: box(30) }),
    ]),
  ).toEqual([]);
  expect(shiftViolations([])).toEqual([]);
});
