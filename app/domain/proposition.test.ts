import { describe, expect, it } from "vitest";
import {
  ConseilProposition,
  PointProposition,
  ProgrammeProposition,
  Proposition,
  SeanceProposition,
  checkRefIssues,
  checkRefs,
  conseilProgress,
  decideConseilItem,
  decideItem,
  parsePropositionNote,
  pointProgress,
  type PointItem,
  type ConseilProposition as Conseil,
  type PointProposition as Point,
} from "./proposition.ts";
import type { Studio } from "./studio.ts";
import { KIND_LABELS } from "../web/studio/propositions.ts";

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
  const variant = (variantOf: string, slug = "renfo-leger", light = true) =>
    SeanceProposition.parse({
      kind: "seance",
      date: "2026-12-07",
      status: "open",
      summary: "s",
      slug,
      variantOf,
      seance: {
        title: "T",
        light,
        phases: [{ title: "C", steps: [{ id: "bbb222", label: "B" }] }],
      },
    });
  it("variante : base introuvable", () => {
    expect(checkRefs(variant("absente"), studio)).toEqual([
      "variante de « absente » : séance introuvable",
    ]);
  });
  it("variante : même slug que la base refusé", () => {
    expect(checkRefs(variant("renfo", "renfo"), studio)).toContain(
      "variante : le slug doit différer de sa base « renfo »",
    );
  });
  it("variante : contrôles de variante légère appliqués", () => {
    expect(checkRefs(variant("renfo", "renfo-leger", false), studio)).toEqual([
      "variante légère : `light: true` manquant",
      "étape bbb222 : en prudence dans renfo, garder `status: caution`",
    ]);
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

const cItem = (o: Record<string, unknown> = {}) => ({
  id: "c1",
  anchor: { exercice: "planche" },
  text: "Souffler en montant",
  why: "première semaine",
  ...o,
});
const conseilProp = (items: unknown[] = [cItem()], status = "open") => ({
  kind: "conseil",
  date: "2026-12-07",
  status,
  summary: "s",
  items,
});
const okConseil = (v: unknown) => ConseilProposition.safeParse(v).success;
const deact = (o: Record<string, unknown> = {}) => ({
  id: "c2",
  action: "deactivate",
  target: "vieux",
  why: "acquis",
  ...o,
});

describe("ConseilProposition", () => {
  it("target non slug refusé avec message de slug", () => {
    const r = ConseilProposition.safeParse(conseilProp([deact({ target: "Pas Un Slug" })]));
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain("slug invalide");
  });
  it("add valide ; action add par défaut, refs []", () => {
    const r = ConseilProposition.parse(conseilProp());
    expect(r.items[0]).toMatchObject({ action: "add", refs: [] });
  });
  it("add sans text refusé, add avec target refusé", () => {
    expect(okConseil(conseilProp([cItem({ text: undefined })]))).toBe(false);
    expect(okConseil(conseilProp([cItem({ anchor: undefined })]))).toBe(false);
    expect(okConseil(conseilProp([cItem({ target: "x" })]))).toBe(false);
  });
  it("deactivate avec anchor ou text refusé ; sans target refusé", () => {
    expect(okConseil(conseilProp([deact()]))).toBe(true);
    expect(okConseil(conseilProp([deact({ anchor: { exercice: "planche" } })]))).toBe(false);
    expect(okConseil(conseilProp([deact({ text: "x" })]))).toBe(false);
    expect(okConseil(conseilProp([deact({ target: undefined })]))).toBe(false);
  });
  it("modified sur deactivate refusé ; modified sur add exige final", () => {
    expect(okConseil(conseilProp([deact({ decision: "modified", final: "x" })]))).toBe(false);
    expect(okConseil(conseilProp([cItem({ decision: "modified" })]))).toBe(false);
    expect(okConseil(conseilProp([cItem({ decision: "modified", final: "Autre" })]))).toBe(true);
    expect(okConseil(conseilProp([cItem({ decision: "accepted", final: "Autre" })]))).toBe(false);
  });
  it("seen refusé", () => {
    expect(okConseil(conseilProp([cItem({ decision: "seen" })]))).toBe(false);
  });
  it("final de 121 caractères ou multiligne refusé", () => {
    const m = (final: string) => conseilProp([cItem({ decision: "modified", final })]);
    expect(okConseil(m("x".repeat(121)))).toBe(false);
    expect(okConseil(m("a\nb"))).toBe(false);
    expect(okConseil(m("x".repeat(120)))).toBe(true);
  });
  it("ids en double ; done sans décision ; outcome sur open", () => {
    expect(okConseil(conseilProp([cItem(), cItem()]))).toBe(false);
    expect(okConseil(conseilProp([cItem()], "done"))).toBe(false);
    expect(okConseil(conseilProp([cItem({ decision: "accepted", outcome: "applied" })]))).toBe(
      false,
    );
    expect(
      okConseil(conseilProp([cItem({ decision: "accepted", outcome: "applied" })], "done")),
    ).toBe(true);
  });
  it("Proposition accepte kind conseil", () => {
    expect(Proposition.safeParse(conseilProp()).success).toBe(true);
  });
});

describe("checkRefs conseil", () => {
  const withConseils = {
    ...studio,
    exercises: [{ slug: "planche" }, { slug: "pompe" }, { slug: "fente" }],
    seances: [
      {
        slug: "renfo",
        title: "R",
        notes: "",
        phases: [
          {
            title: "C",
            steps: [
              { id: "a1", slug: "planche", label: "A" },
              { id: "b2", slug: "pompe", label: "B", status: "caution" },
              { id: "c3", slug: "fente", label: "C", status: "paused" },
            ],
          },
        ],
      },
    ],
    conseils: [
      { slug: "c-coach", source: "coach", active: true },
      { slug: "c-soignant", source: "soignant", active: true },
      { slug: "c-off", source: "coach", active: false },
    ],
  } as unknown as Studio;
  const C = (items: unknown[]) => ConseilProposition.parse(conseilProp(items));
  const issues = (items: unknown[]) => checkRefIssues(C(items), withConseils);

  it("ancre valide, cible coach active : rien", () => {
    expect(issues([cItem(), deact({ target: "c-coach" })])).toEqual([]);
  });
  it("ancre introuvable : erreur d'item", () => {
    expect(issues([cItem({ anchor: { exercice: "inconnu" } })])).toEqual([
      { message: "item c1 : exercice « inconnu » introuvable", item: "c1" },
    ]);
    expect(issues([cItem({ anchor: { seance: "absente" } })])).toEqual([
      { message: "item c1 : séance « absente » introuvable", item: "c1" },
    ]);
  });
  it("ancre sur exercice caution / paused : erreur d'item, non bloquante", () => {
    expect(issues([cItem({ anchor: { exercice: "pompe" } })])).toEqual([
      {
        message:
          "item c1 : exercice « pompe » en prudence dans renfo — seule action permise : voir avec le soignant",
        item: "c1",
      },
    ]);
    expect(issues([cItem({ anchor: { exercice: "fente" } })])[0].message).toContain("en pause");
  });
  it("cible soignant, inactive ou introuvable : erreur d'item", () => {
    expect(issues([deact({ target: "c-soignant" })])).toEqual([
      { message: "item c2 : seuls les conseils du coach", item: "c2" },
    ]);
    expect(issues([deact({ target: "c-off" })])).toEqual([
      { message: "item c2 : conseil « c-off » déjà inactif", item: "c2" },
    ]);
    expect(issues([deact({ target: "absent" })])).toEqual([
      { message: "item c2 : conseil « absent » introuvable", item: "c2" },
    ]);
  });
  it("parsePropositionNote : erreurs d'item hors de blocking", () => {
    const text = `---\nkind: conseil\ndate: 2026-12-07\nstatus: open\nsummary: s\nitems:\n  - { id: c1, anchor: { exercice: pompe }, text: T, why: w }\n---\n`;
    const n = parsePropositionNote("data/propositions/c.md", text, withConseils);
    expect(n.errors).toHaveLength(1);
    expect(n.blocking).toEqual([]);
  });
});

describe("decideConseilItem", () => {
  const C = (items: unknown[] = [cItem(), deact()], status = "open") =>
    ConseilProposition.parse(conseilProp(items, status)) as Conseil;
  it("modified sans final → erreur", () => {
    expect(decideConseilItem(C(), "c1", "modified")).toEqual({
      ok: false,
      error: "texte final requis",
    });
  });
  it("modified avec final trop long → erreur", () => {
    expect(decideConseilItem(C(), "c1", "modified", "x".repeat(121)).ok).toBe(false);
  });
  it("modified sur deactivate, seen → erreur", () => {
    expect(decideConseilItem(C(), "c2", "modified", "x").ok).toBe(false);
    expect(decideConseilItem(C(), "c1", "seen").ok).toBe(false);
  });
  it("re-décider remplace et retire final", () => {
    const m = decideConseilItem(C(), "c1", "modified", "Autre texte");
    expect(m.ok && m.value.items[0].final).toBe("Autre texte");
    const a = m.ok && decideConseilItem(m.value, "c1", "accepted");
    expect(a && a.ok && a.value.items[0]).toMatchObject({ decision: "accepted" });
    expect(a && a.ok && "final" in a.value.items[0]).toBe(false);
  });
  it("item inconnu", () => {
    expect(decideConseilItem(C(), "zz", "accepted")).toEqual({
      ok: false,
      error: "item zz introuvable",
    });
  });
  it("sur done → proposition déjà traitée", () => {
    const done = C([cItem({ decision: "refused" })], "done");
    expect(decideConseilItem(done, "c1", "accepted")).toEqual({
      ok: false,
      error: "proposition déjà traitée",
    });
  });
});

describe("conseilProgress", () => {
  const C = (items: unknown[], status = "open") =>
    ConseilProposition.parse(conseilProp(items, status)) as Conseil;
  it("tout refusé : clôturable, pas applicable", () => {
    expect(conseilProgress(C([cItem({ decision: "refused" })]))).toEqual({
      decided: 1,
      total: 1,
      canApply: false,
      canClose: true,
    });
  });
  it("accepted + non décidé ; accepted + refused", () => {
    expect(conseilProgress(C([cItem({ decision: "accepted" }), deact()]))).toMatchObject({
      canApply: false,
      canClose: false,
    });
    const r = conseilProgress(C([cItem({ decision: "accepted" }), deact({ decision: "refused" })]));
    expect(r).toMatchObject({ canApply: true, canClose: true });
  });
  it("done", () => {
    const r = conseilProgress(C([cItem({ decision: "accepted" })], "done"));
    expect(r).toMatchObject({ canApply: false, canClose: false });
  });
});

describe("proposition de programme", () => {
  const complet = {
    name: "Entretien",
    start: "2026-12-07",
    weeks: 2,
    goal: "entretien",
    rules: [],
    blocks: [
      {
        weeks: 2,
        days: { lun: { items: [{ seance: "souplesse-hanches", main: true }] } },
        changes: [],
      },
    ],
  };
  const suite = { blocks: [{ weeks: 2, days: {}, changes: [] }] };
  const base = {
    kind: "programme",
    date: "2026-12-03",
    status: "open",
    summary: "Programme",
    programme: "entretien-cardio",
    repartition: [{ objectif: "mobilite-a", ou: ["souplesse-hanches", "marche"] }],
  };
  const parse = (o: object) => ProgrammeProposition.safeParse({ ...base, ...o });
  const messages = (o: object) => {
    const r = parse(o);
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it("complet valide, seances par défaut []", () => {
    const r = parse({ complet });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.seances).toEqual([]);
  });
  it("suite valide", () => {
    expect(parse({ suite }).success).toBe(true);
  });
  it("les deux", () => {
    const r = parse({ complet, suite });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues[0]).toMatchObject({
        message: "complet ou suite, pas les deux",
        path: ["complet"],
      });
    }
  });
  it("aucun", () => {
    expect(messages({})).toContain("complet ou suite requis");
  });
  it("ou vide", () => {
    expect(parse({ complet, repartition: [{ objectif: "mobilite-a", ou: [] }] }).success).toBe(
      false,
    );
  });
  it("objectif en double", () => {
    const rep = [
      { objectif: "mobilite-a", ou: ["marche"] },
      { objectif: "mobilite-a", ou: ["velo"] },
    ];
    expect(messages({ complet, repartition: rep })).toContain(
      "objectif en double dans la répartition : mobilite-a",
    );
  });
  it("entre dans l'union Proposition", () => {
    expect(Proposition.safeParse({ ...base, suite }).success).toBe(true);
  });
  it("étiquette", () => {
    expect(KIND_LABELS.programme).toBe("programme");
  });
});

describe("checkRefIssues : séance de bilan", () => {
  const studio = { exercises: [], seances: [], reperes: [{ slug: "planche", kind: "nombre" }] };
  const bilan = (steps: object[]) =>
    SeanceProposition.parse({
      kind: "seance",
      date: "2026-12-07",
      status: "open",
      summary: "s",
      slug: "bilan",
      seance: { title: "Bilan", phases: [{ title: "Tout", steps }] },
      sources: [],
    });
  const check = (steps: object[]) => checkRefIssues(bilan(steps), studio as unknown as Studio);
  const warm = { id: "echauf-1", label: "Marche" };
  const test = (id: string, repere = "planche") => ({ id, repere, label: "Test" });

  it("valide : rien", () => expect(check([warm, test("test-1")])).toEqual([]));
  it("test inconnu, double, avant l'échauffement", () => {
    expect(check([warm, test("test-1", "nope")])[0]!.message).toContain("introuvable");
    expect(check([warm, test("test-1"), test("test-2")])[0]!.message).toContain("deux fois");
    expect(check([test("test-1"), warm])[0]!.message).toContain("échauffement");
  });
});
