import { describe, expect, test } from "vitest";
import type { PointItem, PropositionNote } from "../../domain/proposition";
import type { Seance } from "../../domain/schema";
import type { Studio } from "../../domain/studio";
import type { JournalRef } from "../../node/propositions";
import { itemView, openCount, refText, sortPropositions } from "./propositions";

const note = (slug: string, status: "open" | "done" | null): PropositionNote => ({
  path: `data/propositions/${slug}.md`,
  slug,
  text: "",
  body: "",
  proposition:
    status === null
      ? null
      : {
          kind: "point",
          date: "2026-12-01",
          status,
          summary: "s",
          programme: "demo",
          since: "2026-11-24",
          items: [],
        },
  errors: status === null ? ["invalide"] : [],
  blocking: status === null ? ["invalide"] : [],
});

const seance = {
  slug: "renfo",
  title: "Renfo de base",
  phases: [{ title: "Corps", steps: [{ id: "planche", label: "Planche" }] }],
  notes: "",
} as unknown as Seance;
const studio: Studio = { exercises: [], seances: [seance], programmes: [], conseils: [] };
const journal: JournalRef[] = [
  { id: "j1", date: "2026-12-02", seance: "renfo", label: "" },
  { id: "j2", date: "2026-12-03", seance: null, label: "Marche 30 min" },
];

describe("propositions", () => {
  test("sortPropositions : ouvertes d'abord, puis récentes d'abord", () => {
    const sorted = sortPropositions([
      note("2026-11-01-a", "done"),
      note("2026-11-02-b", "open"),
      note("2026-12-01-c", "done"),
      note("2026-10-01-d", "open"),
    ]);
    expect(sorted.map((p) => p.slug)).toEqual([
      "2026-11-02-b",
      "2026-10-01-d",
      "2026-12-01-c",
      "2026-11-01-a",
    ]);
  });

  test("openCount ignore les traitées et les notes en erreur", () => {
    expect(openCount([note("a", "open"), note("b", "done"), note("c", null)])).toBe(1);
  });

  test("refText : séance, activité, inconnu", () => {
    expect(refText("j1", journal, [seance])).toBe("02/12 · Renfo de base");
    expect(refText("j2", journal, [seance])).toBe("03/12 · Marche 30 min");
    expect(refText("zzz", journal, [seance])).toBe("zzz");
  });

  test("itemView : étape introuvable → id brut ; hold sans dose cible", () => {
    const item: PointItem = {
      id: "i1",
      seance: "renfo",
      step: "inconnue",
      action: "hold",
      from: { sets: 2, reps: 10 },
      why: "x",
      refs: ["j1"],
    };
    const v = itemView(item, studio, journal);
    expect(v.stepLabel).toBe("inconnue");
    expect(v.to).toBeNull();
    expect(v.action).toBe("Tenir");
    expect(v.refs).toEqual(["02/12 · Renfo de base"]);
    const up = itemView(
      { ...item, step: "planche", action: "up", to: { sets: 3, reps: 10 } },
      studio,
      journal,
    );
    expect(up.stepLabel).toBe("Planche");
    expect(up.to).toBe("3 × 10 rép.");
  });
});

test("openCount compte une note ouverte à erreur d'item, pas à erreur de note", () => {
  const itemOnly = { ...note("a", "open"), errors: ["item i1 : étape introuvable"] };
  const blocked = { ...note("b", "open"), errors: ["programme « x » introuvable"] };
  blocked.blocking = blocked.errors;
  expect(openCount([itemOnly, blocked])).toBe(1);
});
