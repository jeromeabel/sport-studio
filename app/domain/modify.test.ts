import { describe, expect, test } from "vitest";
import { modifyChoices, moveLabel } from "./modify";

const today = "2026-11-30"; // lundi

describe("modifyChoices", () => {
  test("séance d'aujourd'hui, demain libre : reporter à demain, changer, pas aujourd'hui", () => {
    expect(
      modifyChoices({ state: "planned", mode: "today", today, target: true, moveTo: "2026-12-01" }),
    ).toEqual([
      { id: "move", label: "Reporter à demain", to: "2026-12-01" },
      { id: "change", label: "Autre séance ou activité" },
      { id: "drop", label: "Pas aujourd'hui" },
    ]);
  });

  test("premier jour libre plus loin : le jour est nommé", () => {
    expect(moveLabel("2026-12-03", today)).toBe("Reporter à jeudi");
    expect(moveLabel("2026-12-01", today)).toBe("Reporter à demain");
  });

  test("aucun jour libre : pas de report", () => {
    expect(
      modifyChoices({ state: "planned", mode: "today", today, target: true }).map((c) => c.id),
    ).toEqual(["change", "drop"]);
  });

  test("jour passé : jamais de report, « Pas faite »", () => {
    expect(
      modifyChoices({
        state: "planned",
        mode: "past",
        today,
        target: true,
        moveTo: "2026-12-01",
      }).map((c) => c.label),
    ).toEqual(["Autre séance ou activité", "Pas faite"]);
  });

  test("jour à venir : report possible, « Autre jour »", () => {
    expect(
      modifyChoices({
        state: "planned",
        mode: "future",
        today,
        target: true,
        moveTo: "2026-12-04",
      }).map((c) => c.label),
    ).toEqual(["Reporter à vendredi", "Autre séance ou activité", "Autre jour"]);
  });

  test("rien à viser : seulement changer", () => {
    expect(
      modifyChoices({
        state: "planned",
        mode: "today",
        today,
        target: false,
        moveTo: "2026-12-01",
      }),
    ).toEqual([{ id: "change", label: "Autre séance ou activité" }]);
  });

  const labels = (a: Parameters<typeof modifyChoices>[0]) => modifyChoices(a).map((c) => c.label);

  test("retirée : remettre d'abord, puis reporter, changer", () => {
    const base = { state: "dropped", today, target: true, moveTo: "2026-12-01" } as const;
    expect(labels({ ...base, mode: "today" })).toEqual([
      "Remettre aujourd'hui",
      "Reporter à demain",
      "Autre séance ou activité",
    ]);
    expect(labels({ ...base, mode: "past" })).toEqual([
      "Remettre ce jour-là",
      "Autre séance ou activité",
    ]);
  });

  test("activité faite : sa durée (et sa distance) d'abord, puis « Pas fait »", () => {
    const base = { state: "done", mode: "today", today, target: false, undoable: true } as const;
    expect(labels({ ...base, effort: "distance" })).toEqual(["Durée et distance", "Pas fait"]);
    expect(labels({ ...base, effort: "duration" })).toEqual(["Durée", "Pas fait"]);
    // Rien de noté : rien à corriger.
    expect(labels({ ...base, state: "planned", effort: "distance" })).not.toContain(
      "Durée et distance",
    );
  });

  test("arrêtée : les mêmes choix qu'une séance prévue", () => {
    const base = { state: "stopped", today, target: true, moveTo: "2026-12-01" } as const;
    expect(labels({ ...base, mode: "today" })).toEqual([
      "Reporter à demain",
      "Autre séance ou activité",
      "Pas aujourd'hui",
    ]);
    expect(labels({ ...base, mode: "past" })).toEqual(["Autre séance ou activité", "Pas faite"]);
  });

  test("décalée : seulement remettre", () => {
    expect(
      modifyChoices({ state: "moved", mode: "today", today, target: true, moveTo: "2026-12-01" }),
    ).toEqual([{ id: "restore", label: "Remettre aujourd'hui" }]);
  });

  test("faite : reporter la séance remplacée, défaire une déclaration, sinon rien", () => {
    const base = { state: "done", today, target: true } as const;
    expect(labels({ ...base, mode: "today", moveTo: "2026-12-01" })).toEqual(["Reporter à demain"]);
    expect(labels({ ...base, mode: "past", undoable: true })).toEqual(["Pas fait"]);
    expect(labels({ ...base, mode: "today" })).toEqual([]);
  });

  test("demain d'abord, puis le premier jour libre ; un seul si c'est le même", () => {
    const go = (moveTo: string) =>
      modifyChoices({
        state: "planned",
        mode: "today",
        today,
        target: true,
        moveTo,
        tomorrow: "2026-12-01",
      })
        .filter((c) => c.id === "move")
        .map((c) => c.label);
    expect(go("2026-12-03")).toEqual(["Reporter à demain", "Reporter à jeudi"]);
    expect(go("2026-12-01")).toEqual(["Reporter à demain"]);
  });
});
