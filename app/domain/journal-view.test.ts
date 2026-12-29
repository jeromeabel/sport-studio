import { describe, expect, test } from "vitest";
import { bundleFixture } from "../test/fixtures/bundle.ts";
import type { JournalEntry, SeanceEntry, StepLog } from "./journal.ts";
import {
  entryFacts,
  entryPhases,
  pendingExport,
  reasonText,
  stepDetail,
  stepText,
} from "./journal-view.ts";

const step = (state: StepLog["state"], extra: Partial<StepLog> = {}): StepLog => ({
  id: "abc",
  label: "Pompes",
  state,
  ...extra,
});

describe("journal-view", () => {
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
    expect(stepText(step("done", { done: { sets: 3, reps: 10 }, redone: 1 }))).toContain(
      "1 série en plus",
    );
    expect(stepText(step("done", { done: { sets: 3, reps: 10 }, redone: 2 }))).toContain(
      "2 séries en plus",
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

const seance = (over: Partial<SeanceEntry> = {}) =>
  ({
    kind: "seance",
    id: "s",
    date: "2026-11-24",
    startedAt: "2026-11-24T08:00:00.000Z",
    seance: "renfo",
    durationSec: 1200,
    note: "",
    steps: [],
    ...over,
  }) as SeanceEntry;

describe("pendingExport", () => {
  const a = seance();
  const b = seance({ id: "b", updatedAt: "2026-11-26T10:00:00.000Z" });
  const free = { kind: "activity", id: "c", date: "2026-11-26", label: "Vélo" } as JournalEntry;
  test("jamais envoyé : tout est à envoyer", () => {
    expect(pendingExport([a, b], null)).toBe(2);
  });
  test("seulement ce qui a été écrit depuis le dernier envoi", () => {
    expect(pendingExport([a, b], "2026-11-25T08:00:00.000Z")).toBe(1);
    expect(pendingExport([a, b, free], "2026-11-26T12:00:00.000Z")).toBe(0);
  });
  test("ancienne date seule : le jour même compte comme à envoyer", () => {
    expect(pendingExport([a, b], "2026-11-26")).toBe(1);
  });
  test("un effacement compte s'il touche une entrée déjà envoyée", () => {
    const gone = seance({ id: "d", removed: true, updatedAt: "2026-11-26T10:00:00.000Z" });
    expect(pendingExport([gone], "2026-11-25T23:00:00.000Z")).toBe(1);
    expect(pendingExport([gone], "2026-11-26T12:00:00.000Z")).toBe(0);
    expect(pendingExport([gone], null)).toBe(0);
    // Commencée puis effacée depuis l'envoi : l'ordinateur ne l'a jamais vue.
    expect(pendingExport([gone], "2026-11-20T00:00:00.000Z")).toBe(0);
  });
});

test("entryFacts : durée, faits sur prévus, douleur ; rien d'inventé", () => {
  const steps = [step("done"), step("skipped")];
  expect(entryFacts(seance({ steps, pain: 2 })).map((f) => f.value)).toEqual([
    "20 min",
    "1 sur 2",
    "2/10",
  ]);
  expect(entryFacts(seance({ durationSec: 0 }))).toEqual([]);
});

test("entryPhases : mêmes phases que la fiche ; étape disparue → « Exercices »", () => {
  const renfo = bundleFixture.seances.find((s) => s.slug === "renfo")!;
  const first = renfo.phases[0]!;
  const steps = [step("done", { id: first.steps[0]!.id }), step("done", { id: "ancienne" })];
  const phases = entryPhases(seance({ steps }), bundleFixture);
  expect(phases.map((p) => p.title)).toEqual([first.title, "Exercices"]);
  expect(entryPhases(seance({ steps }), null)).toHaveLength(1);
});
