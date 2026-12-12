import { describe, expect, test } from "vitest";
import { modifyChoices, moveLabel } from "./modify";

const today = "2026-11-30"; // lundi

describe("modifyChoices", () => {
  test("séance d'aujourd'hui, demain libre : reporter à demain, changer, pas aujourd'hui", () => {
    expect(modifyChoices({ mode: "today", today, seance: true, moveTo: "2026-12-01" })).toEqual([
      { id: "move", label: "Reporter à demain", to: "2026-12-01" },
      { id: "change", label: "Changer de séance" },
      { id: "drop", label: "Pas aujourd'hui" },
    ]);
  });

  test("premier jour libre plus loin : le jour est nommé", () => {
    expect(moveLabel("2026-12-03", today)).toBe("Reporter à jeudi");
    expect(moveLabel("2026-12-01", today)).toBe("Reporter à demain");
  });

  test("aucun jour libre : pas de report", () => {
    expect(modifyChoices({ mode: "today", today, seance: true }).map((c) => c.id)).toEqual([
      "change",
      "drop",
    ]);
  });

  test("jour passé : jamais de report, « Pas faite »", () => {
    expect(
      modifyChoices({ mode: "past", today, seance: true, moveTo: "2026-12-01" }).map(
        (c) => c.label,
      ),
    ).toEqual(["Changer de séance", "Pas faite"]);
  });

  test("jour à venir : report possible, « Pas ce jour-là »", () => {
    expect(
      modifyChoices({ mode: "future", today, seance: true, moveTo: "2026-12-04" }).map(
        (c) => c.label,
      ),
    ).toEqual(["Reporter à vendredi", "Changer de séance", "Pas ce jour-là"]);
  });

  test("activité : seulement changer", () => {
    expect(modifyChoices({ mode: "today", today, seance: false, moveTo: "2026-12-01" })).toEqual([
      { id: "change", label: "Changer de séance" },
    ]);
  });
});
