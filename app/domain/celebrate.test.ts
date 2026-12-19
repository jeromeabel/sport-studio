import { describe, expect, test } from "vitest";
import { celebrateQuote, celebrationOf } from "./celebrate.ts";
import type { SeanceEntry } from "./journal.ts";
import { bundleFixture } from "../test/fixtures/bundle.ts";

const entry: SeanceEntry = {
  kind: "seance",
  id: "e1",
  date: "2026-11-23",
  seance: "renfo",
  durationSec: 42 * 60,
  note: "",
  steps: [
    { id: "a", state: "done" },
    { id: "b", state: "done" },
    { id: "c", state: "skipped" },
  ],
} as unknown as SeanceEntry;
const at = { bundle: bundleFixture, entries: [entry], id: "e1", today: "2026-11-23" };

describe("celebrate", () => {
  test("citation stable dans la journée, un jour sur deux, chacune à son tour", () => {
    const days = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    expect(celebrateQuote("2026-11-23")).toEqual(celebrateQuote("2026-11-23"));
    const quotes = days.map(celebrateQuote).filter((q) => q !== null);
    expect(quotes).toHaveLength(5);
    expect(new Set(quotes.map((q) => q.author)).size).toBe(5);
  });

  test("une séance finie : « Bravo », sans chiffre à lire", () => {
    const c = celebrationOf(at)!;
    expect(c.phrase).toBe("Bravo");
    expect(c.facts).toEqual([]);
  });

  test("entrée introuvable (annulée) : rien à montrer", () => {
    expect(celebrationOf({ ...at, id: "x" })).toBeNull();
  });

  test("séance de bilan : pas de fête, même déclarée", () => {
    const seance = {
      slug: "bilan",
      title: "Bilan",
      phases: [{ name: "Tests", steps: [{ id: "t", label: "Test", repere: "planche" }] }],
    };
    const bundle = { ...bundleFixture, seances: [...bundleFixture.seances, seance] };
    const done = { ...entry, seance: "bilan" } as SeanceEntry;
    const declared = { ...done, status: "declared", steps: [] } as SeanceEntry;
    expect(celebrationOf({ ...at, bundle: bundle as never, entries: [done] })).toBeNull();
    expect(celebrationOf({ ...at, bundle: bundle as never, entries: [declared] })).toBeNull();
  });
});
