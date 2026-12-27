import { describe, expect, it } from "vitest";
import type { Programme, Seance } from "./schema.ts";
import { pickActiveProgramme, resolveSchedule } from "./programme.ts";

const seance = (): Seance => ({
  slug: "renfo",
  title: "Renfo",
  notes: "",
  phases: [
    {
      title: "Corps",
      steps: [
        { id: "abc123", slug: "planche", label: "Planche", dose: { sets: 2, hold: 30 } },
        { id: "def456", label: "Marche" },
      ],
    },
  ],
});

const prog = (over: Partial<Programme> & Pick<Programme, "blocks">): Programme => ({
  slug: "p",
  name: "P",
  start: "2026-11-30",
  weeks: over.blocks.reduce((s, b) => s + b.weeks, 0),
  goal: "g",
  rules: [],
  notes: "",
  ...over,
});

const day: Programme["blocks"][number]["days"] = { lun: { items: [{ seance: "renfo" }] } };

describe("resolveSchedule", () => {
  it("1 bloc x 4 semaines : doses de base, rien de changé", () => {
    const { weeks, errors } = resolveSchedule(
      prog({ blocks: [{ weeks: 4, days: day, changes: [] }] }),
      [seance()],
    );
    expect(errors).toEqual([]);
    expect(weeks).toHaveLength(4);
    weeks.forEach((w, i) => {
      expect(w.week).toBe(i + 1);
      expect(w.block).toBe(1);
      expect(w.days).toEqual(day);
      expect(w.doses).toEqual({ renfo: { abc123: { sets: 2, hold: 30 } } });
      expect(w.changed).toEqual([]);
    });
  });

  it("3 blocs : les changements s'empilent, l'entrée n'est pas modifiée", () => {
    const input = seance();
    const before = structuredClone(input);
    const { weeks, errors } = resolveSchedule(
      prog({
        blocks: [
          { weeks: 2, days: day, changes: [] },
          {
            weeks: 1,
            days: day,
            changes: [{ seance: "renfo", step: "abc123", dose: { sets: 3, hold: 40 } }],
          },
          {
            weeks: 1,
            days: day,
            changes: [{ seance: "renfo", step: "abc123", dose: { sets: 3, hold: 45 } }],
          },
        ],
      }),
      [input],
    );
    expect(errors).toEqual([]);
    expect(weeks.map((w) => w.doses.renfo?.abc123?.hold)).toEqual([30, 30, 40, 45]);
    expect(weeks.map((w) => w.changed.length)).toEqual([0, 0, 1, 1]);
    expect(weeks[2]?.changed).toEqual([{ seance: "renfo", step: "abc123" }]);
    expect(input).toEqual(before);
  });

  it("le premier bloc peut changer une dose, la suite en hérite", () => {
    const changes = [{ seance: "renfo", step: "abc123", dose: { sets: 3, hold: 20 } }];
    const { weeks, errors } = resolveSchedule(
      prog({
        blocks: [
          { weeks: 1, days: day, changes },
          { weeks: 1, days: day, changes: [] },
        ],
      }),
      [seance()],
    );
    expect(errors).toEqual([]);
    expect(weeks.map((w) => w.doses.renfo?.abc123)).toEqual([changes[0]!.dose, changes[0]!.dose]);
    expect(weeks.map((w) => w.changed)).toEqual([[{ seance: "renfo", step: "abc123" }], []]);
  });

  it("les tours changés se cumulent, absents tant que rien ne change", () => {
    const rounds = [{ seance: "renfo", step: "abc123", count: 4 }];
    const { weeks, errors } = resolveSchedule(
      prog({
        blocks: [
          { weeks: 1, days: day, changes: [] },
          { weeks: 1, days: day, changes: [], rounds },
          { weeks: 1, days: {}, changes: [] },
        ],
      }),
      [seance()],
    );
    expect(errors).toEqual([]);
    expect(weeks[0]).not.toHaveProperty("rounds");
    expect(weeks.slice(1).map((w) => w.rounds)).toEqual([
      { renfo: { abc123: 4 } },
      { renfo: { abc123: 4 } },
    ]);
  });

  it("tours d'une étape inconnue : erreur qui la nomme", () => {
    const { weeks, errors } = resolveSchedule(
      prog({
        blocks: [
          { weeks: 1, days: day, changes: [] },
          {
            weeks: 1,
            days: day,
            changes: [],
            rounds: [{ seance: "renfo", step: "zzz", count: 4 }],
          },
        ],
      }),
      [seance()],
    );
    expect(errors).toEqual(["data/programmes/p.md : bloc 2 : étape renfo/zzz introuvable"]);
    expect(weeks[1]).not.toHaveProperty("rounds");
  });

  it("un changement peut donner une dose à une étape sans dose de base", () => {
    const { weeks, errors } = resolveSchedule(
      prog({
        blocks: [
          { weeks: 1, days: day, changes: [] },
          {
            weeks: 1,
            days: day,
            changes: [{ seance: "renfo", step: "def456", dose: { reps: 5 } }],
          },
        ],
      }),
      [seance()],
    );
    expect(errors).toEqual([]);
    expect(weeks[0]?.doses.renfo?.def456).toBeUndefined();
    expect(weeks[1]?.doses.renfo?.def456).toEqual({ reps: 5 });
  });

  it("id ou séance inconnus : erreur avec fichier, bloc, étape ; le reste continue", () => {
    const { weeks, errors } = resolveSchedule(
      prog({
        blocks: [
          { weeks: 1, days: day, changes: [] },
          {
            weeks: 1,
            days: day,
            changes: [
              { seance: "renfo", step: "zzz999", dose: { reps: 1 } },
              { seance: "absente", step: "abc123", dose: { reps: 1 } },
              { seance: "renfo", step: "abc123", dose: { sets: 3, hold: 40 } },
            ],
          },
        ],
      }),
      [seance()],
    );
    expect(errors).toEqual([
      "data/programmes/p.md : bloc 2 : étape renfo/zzz999 introuvable",
      "data/programmes/p.md : bloc 2 : étape absente/abc123 introuvable",
    ]);
    expect(weeks[1]?.doses.renfo).toEqual({ abc123: { sets: 3, hold: 40 } });
    expect(weeks[1]?.changed).toEqual([{ seance: "renfo", step: "abc123" }]);
  });
});

describe("pickActiveProgramme", () => {
  const mk = (slug: string, start: string, weeks: number): Programme =>
    prog({ slug, start, blocks: [{ weeks, days: {}, changes: [] }] });

  it("en cours", () => {
    const a = mk("a", "2026-11-02", 2);
    const b = mk("b", "2026-11-23", 4);
    expect(pickActiveProgramme([a, b], "2026-11-26")?.slug).toBe("b");
    expect(pickActiveProgramme([a, b], "2026-11-15")?.slug).toBe("a");
  });
  it("terminé : le dernier commencé", () => {
    const a = mk("a", "2026-09-07", 2);
    const b = mk("b", "2026-10-05", 2);
    expect(pickActiveProgramme([a, b], "2026-11-26")?.slug).toBe("b");
  });
  it("futur : le plus tôt", () => {
    const a = mk("a", "2027-02-01", 2);
    const b = mk("b", "2027-01-04", 2);
    expect(pickActiveProgramme([a, b], "2026-11-26")?.slug).toBe("b");
  });
  it("entre deux programmes : celui qui vient, pas celui qui est fini", () => {
    const a = mk("a", "2026-10-05", 2);
    const b = mk("b", "2026-11-30", 2);
    expect(pickActiveProgramme([a, b], "2026-11-26")?.slug).toBe("b");
  });
  it("vide : null", () => {
    expect(pickActiveProgramme([], "2026-11-26")).toBeNull();
  });
  it("le dernier jour du programme est exclu", () => {
    const a = mk("a", "2026-11-02", 1); // dernier jour exclu : 2026-11-09
    const b = mk("b", "2026-10-26", 4); // en cours jusqu'au 2026-11-23
    // si le 2026-11-09 comptait pour a, a (le plus récent en cours) l'emporterait
    expect(pickActiveProgramme([a, b], "2026-11-09")?.slug).toBe("b");
    expect(pickActiveProgramme([a, b], "2026-11-08")?.slug).toBe("a");
  });
});
