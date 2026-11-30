import { describe, expect, test } from "vitest";
import type { StepLog } from "./journal.ts";
import { reasonText, stepCounts, stepDetail, stepText } from "./journal-view.ts";

const step = (state: StepLog["state"], extra: Partial<StepLog> = {}): StepLog => ({
  id: "abc",
  label: "Pompes",
  state,
  ...extra,
});

describe("journal-view", () => {
  test("comptes : pluriels et partie passée omise à zéro", () => {
    expect(stepCounts([step("done"), step("done"), step("skipped"), step("skipped")])).toBe(
      "2 faites · 2 passées",
    );
    expect(stepCounts([step("done"), step("skipped")])).toBe("1 faite · 1 passée");
    expect(stepCounts([step("done")])).toBe("1 faite");
  });

  test("raisons en clair", () => {
    expect(reasonText("pain", 5)).toBe("douleur 5/10");
    expect(reasonText("time", undefined)).toBe("pas le temps");
    expect(reasonText("other", undefined)).toBe("autre");
    expect(reasonText(undefined, undefined)).toBe("");
  });

  test("texte d'étape : dose faite, ajusté, passée", () => {
    expect(stepText(step("done", { done: { sets: 3, reps: 10 }, adjusted: true }))).toBe(
      "3 × 10 rép. · ajusté",
    );
    expect(stepText(step("skipped", { reason: "time" }))).toBe("passée : pas le temps");
    expect(stepText(step("skipped", { reason: "other" }))).toBe("passée : autre");
  });

  test("passée sans raison : « passée », rien d'inventé", () => {
    expect(stepText(step("skipped"))).toBe("passée");
  });

  test("détail d'étape : douleur en nombre et note telle quelle", () => {
    expect(stepDetail(step("done"))).toBe("");
    expect(stepDetail(step("done", { pain: 4 }))).toBe("douleur 4/10");
    expect(stepDetail(step("done", { note: "genou raide" }))).toBe("genou raide");
    expect(stepDetail(step("done", { pain: 0, note: "ok" }))).toBe("douleur 0/10 · ok");
    // Douleur déjà dite par la raison « passée : douleur 5/10 » : pas répétée.
    expect(stepDetail(step("skipped", { reason: "pain", pain: 5, note: "n" }))).toBe("n");
  });
});
