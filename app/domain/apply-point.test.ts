import { describe, expect, it } from "vitest";
import { applyPoint, targetWeek } from "./apply-point.ts";
import { PointProposition, type PointItem } from "./proposition.ts";
import { ProgrammeFrontmatter, type Block, type Programme, type Seance } from "./schema.ts";

const seance = (status?: "paused" | "caution"): Seance => ({
  slug: "renfo",
  title: "Renfo",
  notes: "",
  phases: [
    {
      title: "Corps",
      steps: [
        { id: "aaa111", label: "Pompes", dose: { sets: 3, reps: 10 }, ...(status && { status }) },
        { id: "bbb222", label: "Gainage", dose: { sets: 2, hold: 30 } },
      ],
    },
  ],
});

const days: Block["days"] = { lun: { items: [{ seance: "renfo" }] } };
const prog = (blocks: Block[]): Programme => ({
  slug: "p",
  name: "P",
  start: "2026-11-02",
  weeks: blocks.reduce((s, b) => s + b.weeks, 0),
  goal: "g",
  rules: [],
  notes: "",
  blocks,
});
const four = () => prog([{ weeks: 4, days, changes: [] }]);

const up = (over: Partial<PointItem> = {}): PointItem => ({
  id: "i1",
  seance: "renfo",
  step: "aaa111",
  action: "up",
  from: { sets: 3, reps: 10 },
  to: { sets: 3, reps: 12 },
  why: "propre",
  refs: [],
  decision: "accepted",
  ...over,
});
const point = (items: PointItem[], status: "open" | "done" = "open"): PointProposition => ({
  kind: "point",
  date: "2026-11-10",
  status,
  summary: "s",
  programme: "p",
  since: "2026-11-02",
  items,
});

describe("targetWeek", () => {
  const p = { start: "2026-11-02", weeks: 4 };
  it("aux bornes", () => {
    expect(targetWeek(p, "2026-11-02")).toEqual({ ok: true, week: 2, monday: "2026-11-09" });
    expect(targetWeek(p, "2026-11-08")).toEqual({ ok: true, week: 2, monday: "2026-11-09" });
    expect(targetWeek(p, "2026-11-09")).toEqual({ ok: true, week: 3, monday: "2026-11-16" });
    expect(targetWeek(p, "2026-11-01")).toEqual({
      ok: false,
      reason: "programme pas encore commencé (début lundi 02/11)",
    });
    const over = {
      ok: false,
      reason: "programme fini — créer la suite (Programmes → À la suite) puis refaire le point",
    };
    expect(targetWeek(p, "2026-11-23")).toEqual(over);
    expect(targetWeek(p, "2026-12-07")).toEqual(over);
  });
});

describe("applyPoint", () => {
  it("coupe le bloc", () => {
    const r = applyPoint(four(), [seance()], point([up()]), "2026-11-10");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.programme.blocks).toEqual([
      { weeks: 2, days, changes: [] },
      {
        weeks: 2,
        days,
        changes: [{ seance: "renfo", step: "aaa111", dose: { sets: 3, reps: 12 } }],
      },
    ]);
    expect(r.programme.weeks).toBe(4);
    expect(r.changed).toBe(true);
    expect(r.week).toBe(3);
    expect(r.monday).toBe("2026-11-16");
    expect(r.proposition.status).toBe("done");
    expect(r.proposition.items[0]?.outcome).toBe("applied");
    expect(PointProposition.safeParse(r.proposition).success).toBe(true);
  });

  it("fusionne dans le bloc qui commence à w+1 et remplace un change existant", () => {
    const p = prog([
      { weeks: 2, days, changes: [] },
      {
        weeks: 2,
        days,
        changes: [
          { seance: "renfo", step: "bbb222", dose: { sets: 2, hold: 35 } },
          { seance: "renfo", step: "aaa111", dose: { sets: 3, reps: 10 } },
        ],
      },
    ]);
    const item = up({
      id: "i2",
      step: "bbb222",
      from: { sets: 2, hold: 30 },
      to: { sets: 2, hold: 40 },
    });
    const r = applyPoint(p, [seance()], point([item]), "2026-11-09");
    // from ne correspond pas : bbb222 vaut 30 en s2, la cible s3 vaut 35 → obsolète
    expect(r.ok && r.proposition.items[0]?.outcome).toBe("obsolete");
    const ok = up({
      id: "i2",
      step: "bbb222",
      from: { sets: 2, hold: 35 },
      to: { sets: 2, hold: 40 },
    });
    const r2 = applyPoint(p, [seance()], point([ok]), "2026-11-09");
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.programme.blocks).toHaveLength(2);
    expect(r2.programme.blocks[1]?.changes).toEqual([
      { seance: "renfo", step: "aaa111", dose: { sets: 3, reps: 10 } },
      { seance: "renfo", step: "bbb222", dose: { sets: 2, hold: 40 } },
    ]);
  });

  it("modified applique final et reste modified", () => {
    const it = up({ decision: "modified", final: { sets: 3, reps: 11 } });
    const r = applyPoint(four(), [seance()], point([it]), "2026-11-10");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.programme.blocks[1]?.changes[0]?.dose).toEqual({ sets: 3, reps: 11 });
    expect(r.proposition.items[0]?.decision).toBe("modified");
  });

  it("obsolete : programme inchangé si rien n'est appliqué", () => {
    const it = up({ from: { sets: 3, reps: 8 } });
    const p = four();
    const r = applyPoint(p, [seance()], point([it]), "2026-11-10");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.changed).toBe(false);
    expect(r.programme).toEqual(p);
    expect(r.proposition.items[0]).toMatchObject({
      outcome: "obsolete",
      outcomeNote: "le programme a changé depuis la proposition",
    });
  });

  it("étape disparue ou en prudence : blocked", () => {
    const gone = applyPoint(four(), [seance()], point([up({ step: "zzz999" })]), "2026-11-10");
    expect(gone.ok && gone.proposition.items[0]).toMatchObject({
      outcome: "blocked",
      outcomeNote: "étape introuvable",
    });
    const caution = applyPoint(four(), [seance("caution")], point([up()]), "2026-11-10");
    expect(caution.ok && caution.proposition.items[0]).toMatchObject({
      outcome: "blocked",
      outcomeNote: "étape en pause ou en prudence : voir avec le soignant",
    });
  });

  it("refused et seen : pas d'outcome", () => {
    const items = [
      up({ id: "a", decision: "refused" }),
      up({ id: "b", action: "hold", decision: "seen", to: undefined }),
      up({ id: "c", step: "bbb222", from: { sets: 2, hold: 30 }, to: { sets: 2, hold: 40 } }),
    ];
    const r = applyPoint(four(), [seance()], point(items), "2026-11-10");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.proposition.items[0]?.outcome).toBeUndefined();
    expect(r.proposition.items[1]?.outcome).toBeUndefined();
    expect(r.proposition.items[2]?.outcome).toBe("applied");
  });

  it("blocs suivants intacts", () => {
    const third: Block = {
      weeks: 2,
      days,
      changes: [{ seance: "renfo", step: "bbb222", dose: { sets: 2, hold: 45 } }],
    };
    const p = prog([{ weeks: 1, days, changes: [] }, { weeks: 3, days, changes: [] }, third]);
    const r = applyPoint(p, [seance()], point([up()]), "2026-11-10");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.programme.blocks).toHaveLength(4);
    expect(r.programme.blocks[3]).toEqual(third);
    expect(ProgrammeFrontmatter.safeParse(r.programme).success).toBe(true);
  });

  it("refuse une proposition déjà traitée", () => {
    expect(applyPoint(four(), [seance()], point([up()], "done"), "2026-11-10")).toEqual({
      ok: false,
      reason: "proposition déjà traitée",
    });
  });

  it("refuse un autre programme, une décision manquante, un programme fini", () => {
    expect(
      applyPoint(four(), [seance()], { ...point([up()]), programme: "x" }, "2026-11-10"),
    ).toEqual({
      ok: false,
      reason: "proposition pour un autre programme",
    });
    const r = applyPoint(four(), [seance()], point([up({ decision: undefined })]), "2026-11-10");
    expect(r).toEqual({ ok: false, reason: "décider chaque ligne, au moins une acceptée" });
    const late = applyPoint(four(), [seance()], point([up()]), "2026-11-25");
    expect(late.ok).toBe(false);
  });
});
