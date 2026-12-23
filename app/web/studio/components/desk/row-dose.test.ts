import { describe, expect, test } from "vitest";
import { extraDetail, repeatsDose, rowDose } from "./row-dose";

describe("rowDose", () => {
  test.each([
    [{ sets: 3, reps: 12, rest: 60 }, "3 × 12 · repos 60 s"],
    [{ sets: 3, reps: [8, 10] as [number, number], rest: 60 }, "3 × 8–10 · repos 60 s"],
    [{ reps: 10 }, "10 rép."],
    [{ sets: 1, reps: 10, rest: 0 }, "10 rép."],
    [{ sets: 2, hold: 30, side: true as const, rest: 45 }, "2 × 30 s par côté · repos 45 s"],
    [{ duration: 300 }, "5 min"],
  ])("%j → %s", (dose, text) => expect(rowDose(dose)).toBe(text));
  test("sans dose : rien", () => expect(rowDose(undefined)).toBe(""));
});

describe("repeatsDose", () => {
  const dose = { sets: 3, reps: 10, rest: 60 };
  test.each(["10 rép.", "3 × 10", "3 x 10 répétitions", "3 séries de 10", "3 × 10, repos 1 min"])(
    "redit la dose : %s",
    (t) => expect(repeatsDose(t, dose)).toBe(true),
  );
  test.each([
    "12 rép.",
    "4 × 10",
    "3 × 10 lent",
    "10",
    "10 s",
    "3 × 10 par côté",
    "3 × 10, repos 30 s",
  ])("dit autre chose : %s", (t) => expect(repeatsDose(t, dose)).toBe(false));
  test("tenue, côté, fourchette, minutes", () => {
    expect(repeatsDose("30 s par côté", { hold: 30, side: true })).toBe(true);
    expect(repeatsDose("8 à 10 rép.", { reps: [8, 10] })).toBe(true);
    expect(repeatsDose("2 min", { duration: 120 })).toBe(true);
  });
  test("sans dose : le texte reste", () => expect(repeatsDose("10 rép.", undefined)).toBe(false));
});

describe("extraDetail", () => {
  const dose = { sets: 3, reps: 10, rest: 60 };
  test.each([
    ["3 × 10", ""],
    ["3 × 10, repos 1 min", ""],
    ["3 × 10, dos droit · lent", "dos droit · lent"],
    ["complètes · 3 × 10", "complètes"],
    ["dos droit · 3 × 10 · lent, souple", "dos droit · lent, souple"],
    ["4 × 10, dos droit", "4 × 10, dos droit"],
    ["en 1,5 s", "en 1,5 s"],
  ])("%s → « %s »", (detail, extra) => expect(extraDetail(detail, dose)).toBe(extra));
  test("sans détail : rien ; sans dose : tout le texte", () => {
    expect(extraDetail(undefined, dose)).toBe("");
    expect(extraDetail("10 rép., lent", undefined)).toBe("10 rép., lent");
  });
});
