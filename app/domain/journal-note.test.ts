import { describe, expect, it } from "vitest";
import type { ActivityEntry, SeanceEntry } from "./journal.ts";
import { entryToNote, mergeJournal, noteFileName, noteToEntry } from "./journal-note.ts";

const seance: SeanceEntry = {
  kind: "seance",
  id: "k3j9x2",
  date: "2026-11-20",
  startedAt: "2026-11-20T07:30:00.000Z",
  seance: "renfo-a",
  programme: "hiver",
  week: 2,
  durationSec: 1260,
  pain: 2,
  note: "Bonne séance\nun peu raide",
  steps: [
    {
      id: "a1",
      slug: "planche",
      label: "Planche",
      state: "done",
      planned: { sets: 3, hold: 30 },
      done: { sets: 3, hold: 30 },
    },
    { id: "b2", label: "Pont", state: "skipped", planned: { sets: 2, reps: 10 }, reason: "pain" },
  ],
};

const activity: ActivityEntry = {
  kind: "activity",
  id: "Z/9 x",
  date: "2026-11-21",
  activity: "velo",
  label: "Vélo",
};

describe("noteFileName", () => {
  it("date, séance ou activité, id assaini", () => {
    expect(noteFileName(seance)).toBe("2026-11-20-renfo-a-k3j9x2.md");
    expect(noteFileName(activity)).toBe("2026-11-21-velo-z-9-x.md");
  });

  it("date hostile : aucun séparateur de chemin", () => {
    const name = noteFileName({ ...activity, date: "../../../etc/x" });
    expect(name).not.toMatch(/[/\\]|\.\./);
    expect(name).toBe("etc-x-velo-z-9-x.md");
  });

  it("id préfixé par la séance : pas de doublon", () => {
    expect(noteFileName({ ...seance, id: "renfo-a-17957" })).toBe("2026-11-20-renfo-a-17957.md");
  });
});

describe("entryToNote / noteToEntry", () => {
  it("aller-retour sans perte", () => {
    for (const e of [seance, activity]) expect(noteToEntry(entryToNote(e))).toEqual(e);
  });

  it("corps lisible : note, étapes faites et passées", () => {
    const text = entryToNote(seance);
    expect(text).toContain("# renfo-a — 2026-11-20");
    expect(text).toContain("Douleur de fin : 2/10");
    expect(text).toContain("- [x] Planche — 3 × 30 s");
    expect(text).toContain("- [ ] Pont — passée (douleur)");
    expect(text).toContain("Bonne séance");
  });

  it("frontmatter invalide → erreur", () => {
    expect(() => noteToEntry("---\nkind: seance\nid: x\n---\n")).toThrow();
  });
});

describe("mergeJournal", () => {
  it("ajoute les nouvelles, ignore les identiques, signale les conflits", () => {
    const changed = { ...seance, note: "autre" };
    const r = mergeJournal([seance], [changed, activity]);
    expect(r.added).toEqual([activity]);
    expect(r.same).toBe(0);
    expect(r.conflicts).toEqual(["k3j9x2"]);
    expect(mergeJournal([seance], [seance]).same).toBe(1);
  });

  it("identique malgré un ordre de clés différent", () => {
    const reordered = Object.fromEntries(Object.entries(seance).reverse()) as SeanceEntry;
    expect(mergeJournal([seance], [reordered]).same).toBe(1);
  });
});
