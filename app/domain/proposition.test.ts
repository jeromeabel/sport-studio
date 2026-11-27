import { describe, expect, it } from "vitest";
import {
  PointProposition,
  SeanceProposition,
  checkRefs,
  decideItem,
  parsePropositionNote,
  pointProgress,
  type PointItem,
  type PointProposition as Point,
} from "./proposition";
import type { Studio } from "./studio";

const item = (o: Partial<PointItem> = {}) => ({
  id: "p1",
  seance: "renfo",
  step: "aaa111",
  action: "up",
  from: { sets: 3, reps: 12 },
  to: { sets: 3, reps: 14 },
  why: "propre",
  refs: [],
  ...o,
});
const point = (items: unknown[] = [item()], status = "open") => ({
  kind: "point",
  date: "2026-12-07",
  status,
  summary: "s",
  programme: "prog",
  since: "2026-11-30",
  items,
});
const bad = (v: unknown) => PointProposition.safeParse(v).success;

describe("PointProposition", () => {
  it("valide de base", () => expect(bad(point())).toBe(true));
  it("up sans to", () => expect(bad(point([item({ to: undefined })]))).toBe(false));
  it("up avec to === from", () => {
    expect(bad(point([item({ to: { reps: 12, sets: 3 } })]))).toBe(false);
  });
  it("hold avec to", () => expect(bad(point([item({ action: "hold" })]))).toBe(false));
  it("hold accepted refusé, seen ok", () => {
    const h = { action: "hold", to: undefined } as const;
    expect(bad(point([item({ ...h, decision: "accepted" })]))).toBe(false);
    expect(bad(point([item({ ...h, decision: "seen" })]))).toBe(true);
  });
  it("up seen refusé ; soignant seen ok", () => {
    expect(bad(point([item({ decision: "seen" })]))).toBe(false);
    const s = { action: "soignant", to: undefined, decision: "seen" } as const;
    expect(bad(point([item(s)]))).toBe(true);
  });
  it("modified sans final / accepted avec final", () => {
    expect(bad(point([item({ decision: "modified" })]))).toBe(false);
    expect(bad(point([item({ decision: "accepted", final: { sets: 3, reps: 13 } })]))).toBe(false);
    expect(bad(point([item({ decision: "modified", final: { sets: 3, reps: 13 } })]))).toBe(true);
  });
  it("outcome sur refused ou sur open", () => {
    expect(bad(point([item({ decision: "refused", outcome: "applied" })], "done"))).toBe(false);
    expect(bad(point([item({ decision: "accepted", outcome: "applied" })], "open"))).toBe(false);
    expect(bad(point([item({ decision: "accepted", outcome: "applied" })], "done"))).toBe(true);
  });
  it("done avec item sans décision ; open toutes décisions", () => {
    expect(bad(point([item()], "done"))).toBe(false);
    expect(bad(point([item({ decision: "accepted" })], "open"))).toBe(true);
  });
  it("ids en double : message avec l'id", () => {
    const r = PointProposition.safeParse(point([item(), item()]));
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("p1");
  });
});

describe("SeanceProposition", () => {
  const seance = (step: string) => ({
    kind: "seance",
    date: "2026-12-07",
    status: "open",
    summary: "s",
    slug: "mobilite",
    seance: {
      title: "T",
      phases: [{ title: "Corps", steps: [{ id: "aaa111", label: "E" }] }],
    },
    sources: [{ step, text: "règle" }],
  });
  it("source sur étape inconnue", () => {
    expect(SeanceProposition.safeParse(seance("zzz999")).success).toBe(false);
    expect(SeanceProposition.safeParse(seance("aaa111")).success).toBe(true);
  });
  it("slug invalide", () => {
    expect(SeanceProposition.safeParse({ ...seance("aaa111"), slug: "Abc" }).success).toBe(false);
  });
});

const studio = {
  exercises: [{ slug: "planche" }],
  seances: [
    {
      slug: "renfo",
      title: "R",
      notes: "",
      phases: [
        {
          title: "C",
          steps: [
            { id: "aaa111", label: "A" },
            { id: "bbb222", label: "B", status: "caution" },
            { id: "ccc333", label: "C", status: "paused" },
          ],
        },
      ],
    },
  ],
  programmes: [{ slug: "prog" }],
} as unknown as Studio;
const P = (o: Partial<PointItem>, programme = "prog") =>
  PointProposition.parse({ ...point([item(o)]), programme });

describe("checkRefs", () => {
  it("programme inconnu", () => {
    expect(checkRefs(P({}, "x"), studio)).toEqual(["programme « x » introuvable"]);
  });
  it("étape inconnue", () => {
    expect(checkRefs(P({ step: "zzz999" }), studio)).toEqual([
      "item p1 : étape renfo/zzz999 introuvable",
    ]);
  });
  it("up sur caution, down sur paused", () => {
    expect(checkRefs(P({ step: "bbb222" }), studio)).toEqual([
      "item p1 : étape en prudence — seule action permise : voir avec le soignant",
    ]);
    expect(checkRefs(P({ step: "ccc333", action: "down" }), studio)).toEqual([
      "item p1 : étape en pause — seule action permise : voir avec le soignant",
    ]);
  });
  it("soignant sur paused : ok", () => {
    expect(checkRefs(P({ step: "ccc333", action: "soignant", to: undefined }), studio)).toEqual([]);
  });
  it("seance : exercice inconnu", () => {
    const p = SeanceProposition.parse({
      kind: "seance",
      date: "2026-12-07",
      status: "open",
      summary: "s",
      slug: "m",
      seance: {
        title: "T",
        phases: [{ title: "C", steps: [{ id: "aaa111", slug: "inconnu", label: "E" }] }],
      },
    });
    expect(checkRefs(p, studio)).toEqual(["étape aaa111 : exercice « inconnu » introuvable"]);
  });
});

describe("parsePropositionNote", () => {
  const text = (o: Partial<PointItem> = {}, programme = "prog") =>
    `---\nkind: point\ndate: 2026-12-07\nstatus: open\nsummary: s\nprogramme: ${programme}\nsince: 2026-11-30\nitems:\n  - { id: p1, seance: renfo, step: ${o.step ?? "aaa111"}, action: up, from: { reps: 12 }, to: { reps: 14 }, why: w }\n---\nCorps libre.\n`;
  it("YAML cassé", () => {
    const n = parsePropositionNote("data/propositions/a.md", "---\na: [\n---\n", studio);
    expect(n.proposition).toBeNull();
    expect(n.errors[0]).toMatch(/^data\/propositions\/a\.md : /);
  });
  it("refs en erreur : proposition gardée", () => {
    const n = parsePropositionNote("data/propositions/a.md", text({}, "x"), studio);
    expect(n.proposition).not.toBeNull();
    expect(n.errors).not.toEqual([]);
  });
  it("slug et corps", () => {
    const n = parsePropositionNote("data/propositions/2026-12-07-point.md", text(), studio);
    expect(n.slug).toBe("2026-12-07-point");
    expect(n.body).toBe("Corps libre.\n");
    expect(n.errors).toEqual([]);
  });
});

describe("decideItem", () => {
  const p = (items = [item()], status = "open") =>
    PointProposition.parse(point(items, status)) as Point;
  it("décision interdite", () => {
    expect(decideItem(p(), "p1", "seen").ok).toBe(false);
  });
  it("modified sans final", () => expect(decideItem(p(), "p1", "modified").ok).toBe(false));
  it("re-décider remplace et retire final", () => {
    const m = decideItem(p(), "p1", "modified", { sets: 3, reps: 13 });
    expect(m.ok && m.value.items[0].final).toEqual({ sets: 3, reps: 13 });
    const a = m.ok && decideItem(m.value, "p1", "accepted");
    expect(a && a.ok && a.value.items[0]).toMatchObject({ decision: "accepted" });
    expect(a && a.ok && "final" in a.value.items[0]).toBe(false);
  });
  it("note done", () => {
    const done = p([item({ decision: "accepted" })], "done");
    expect(decideItem(done, "p1", "refused")).toEqual({
      ok: false,
      error: "proposition déjà traitée",
    });
  });
});

describe("pointProgress", () => {
  const h = { action: "hold", to: undefined, id: "p2" } as const;
  const mk = (a: Partial<PointItem>, b: Partial<PointItem>, status = "open") =>
    PointProposition.parse(point([item(a), item({ ...h, ...b })], status)) as Point;
  it("refused + seen : clôturable", () => {
    expect(pointProgress(mk({ decision: "refused" }, { decision: "seen" }))).toMatchObject({
      decided: 2,
      total: 2,
      canClose: true,
      canApply: false,
    });
  });
  it("accepted + seen : applicable", () => {
    const r = pointProgress(mk({ decision: "accepted" }, { decision: "seen" }));
    expect(r.canApply).toBe(true);
    expect(r.canClose).toBe(true);
  });
  it("un sans décision", () => {
    expect(pointProgress(mk({ decision: "accepted" }, {}))).toMatchObject({
      canApply: false,
      canClose: false,
    });
  });
  it("done", () => {
    const r = pointProgress(mk({ decision: "accepted" }, { decision: "seen" }, "done"));
    expect(r).toMatchObject({ canApply: false, canClose: false });
  });
});
