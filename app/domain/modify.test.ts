import { describe, expect, test } from "vitest";
import { modifyChoices, moveLabel } from "./modify";

const today = "2026-11-30"; // lundi

describe("modifyChoices", () => {
  test("séance d'aujourd'hui, demain libre : reporter à demain, changer, pas aujourd'hui", () => {
    expect(
      modifyChoices({ state: "planned", mode: "today", today, seance: true, moveTo: "2026-12-01" }),
    ).toEqual([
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
    expect(
      modifyChoices({ state: "planned", mode: "today", today, seance: true }).map((c) => c.id),
    ).toEqual(["change", "drop"]);
  });

  test("jour passé : jamais de report, « Pas faite »", () => {
    expect(
      modifyChoices({
        state: "planned",
        mode: "past",
        today,
        seance: true,
        moveTo: "2026-12-01",
      }).map((c) => c.label),
    ).toEqual(["J'ai fait autre chose", "Pas faite"]);
  });

  test("jour à venir : report possible, « Pas ce jour-là »", () => {
    expect(
      modifyChoices({
        state: "planned",
        mode: "future",
        today,
        seance: true,
        moveTo: "2026-12-04",
      }).map((c) => c.label),
    ).toEqual(["Reporter à vendredi", "Changer de séance", "Pas ce jour-là"]);
  });

  test("activité : seulement changer", () => {
    expect(
      modifyChoices({
        state: "planned",
        mode: "today",
        today,
        seance: false,
        moveTo: "2026-12-01",
      }),
    ).toEqual([{ id: "change", label: "Changer de séance" }]);
  });

  const labels = (a: Parameters<typeof modifyChoices>[0]) => modifyChoices(a).map((c) => c.label);

  test("retirée : reporter, changer, remettre", () => {
    const base = { state: "dropped", today, seance: true, moveTo: "2026-12-01" } as const;
    expect(labels({ ...base, mode: "today" })).toEqual([
      "Reporter à demain",
      "Changer de séance",
      "Remettre aujourd'hui",
    ]);
    expect(labels({ ...base, mode: "past" })).toEqual([
      "J'ai fait autre chose",
      "Remettre ce jour-là",
    ]);
  });

  test("arrêtée : les mêmes choix qu'une séance prévue", () => {
    const base = { state: "stopped", today, seance: true, moveTo: "2026-12-01" } as const;
    expect(labels({ ...base, mode: "today" })).toEqual([
      "Reporter à demain",
      "Changer de séance",
      "Pas aujourd'hui",
    ]);
    expect(labels({ ...base, mode: "past" })).toEqual(["J'ai fait autre chose", "Pas faite"]);
  });

  test("décalée : seulement remettre", () => {
    expect(
      modifyChoices({ state: "moved", mode: "today", today, seance: true, moveTo: "2026-12-01" }),
    ).toEqual([{ id: "restore", label: "Remettre aujourd'hui" }]);
  });

  test("faite : reporter la séance remplacée, défaire une déclaration, sinon rien", () => {
    const base = { state: "done", today, seance: true } as const;
    expect(labels({ ...base, mode: "today", moveTo: "2026-12-01" })).toEqual(["Reporter à demain"]);
    expect(labels({ ...base, mode: "past", declared: true })).toEqual(["Marquer non faite"]);
    expect(labels({ ...base, mode: "today" })).toEqual([]);
  });
});
