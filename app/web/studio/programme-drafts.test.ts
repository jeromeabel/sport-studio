// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { draftForm, placeItem, programmeDraft, useProgrammeDrafts } from "./programme-drafts";
import { programmeGroups, programmeIssues } from "./programme-view";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";

const api = vi.hoisted(() => ({ saveNote: vi.fn(), deleteNote: vi.fn(), getState: vi.fn() }));
vi.mock("./api", () => api);

const P = "data/programmes/p.md";
const programme = (slug: string, name: string, start: string) => ({
  slug,
  name,
  start,
  weeks: 4,
  goal: "Tenir",
  rules: [],
  blocks: [{ weeks: 4, changes: [], days: { lun: { items: [{ seance: "a", main: true }] } } }],
  tests: [{ week: 4, day: "ven", repere: "r" }],
  notes: "Texte",
});
const state = (version = "p1", name = "P") =>
  ({
    studio: {
      seances: ["a", "b"].map((slug) => ({
        slug,
        title: slug.toUpperCase(),
        phases: [],
        notes: "",
      })),
      exercises: [],
      reperes: [{ slug: "r", label: "Test inventé" }],
      programmes: [programme("p", name, "2026-11-30"), programme("q", "Q", "2027-01-04")],
    },
    versions: { [P]: version, "data/programmes/q.md": "q1" },
    comments: {},
    invalid: [],
    propositions: [],
  }) as never;
const main = (seance: string) => ({ items: [{ seance, main: true as const }] });

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
  useStudioStore().apply(state());
});

test("un brouillon garde les objectifs du plan et les choix voulus", () => {
  const extra = { objectifs: [{ id: "o1", cibles: ["force"] }], voulu: ["regle:x"] };
  const draft = programmeDraft({ ...programme("p", "P", "2026-11-30"), ...extra } as never, "");
  expect(draftForm(draft)).toMatchObject(extra);
});

describe("placeItem", () => {
  test("principal : remplace le principal, garde le reste", () => {
    const plan = { items: [{ seance: "a", main: true as const }, { seance: "c" }] };
    expect(placeItem(plan, { seance: "b" }, true).items).toEqual([
      { seance: "b", main: true },
      { seance: "c" },
    ]);
  });
  test("en plus : s'ajoute à la fin, une seule fois", () => {
    const plan = placeItem(main("a"), { seance: "b" }, false);
    expect(plan.items).toEqual([{ seance: "a", main: true }, { seance: "b" }]);
    expect(placeItem(plan, { seance: "b" }, false)).toBe(plan);
  });
  test("un « en plus » devient principal sans se répéter", () => {
    const plan = { items: [{ seance: "a", main: true as const }, { seance: "b" }] };
    expect(placeItem(plan, { seance: "b" }, true).items).toEqual([{ seance: "b", main: true }]);
  });
  test("jour vide", () => {
    expect(placeItem(undefined, { seance: "a" }, true)).toEqual(main("a"));
  });
});

describe("useProgrammeDrafts", () => {
  test("la semaine type change toutes les semaines, une semaine choisie elle seule", () => {
    const d = useProgrammeDrafts();
    d.open("p");
    expect(d.isDirty("p")).toBe(false);
    d.setDay("mar", main("b"));
    d.week = 3;
    d.setDay("mar", main("a"));
    const plan = d.entry!.draft.plan;
    expect(plan.type.mar).toEqual(main("b"));
    expect(plan.exceptions).toEqual([{ week: 3, day: "mar", plan: main("a") }]);
    const { blocks } = draftForm(d.entry!.draft);
    expect(blocks.map((b) => b.weeks)).toEqual([2, 1, 1]);
    expect(blocks.reduce((n, b) => n + b.weeks, 0)).toBe(4);
  });

  test("annuler rend l'état d'avant, et le brouillon redevient propre", () => {
    const d = useProgrammeDrafts();
    d.open("p");
    d.setDay("mar", main("b"), { toast: "B : mardi." });
    expect(useSeanceDrafts().toast?.text).toBe("B : mardi.");
    expect(d.undo("p")).toBe(true);
    expect(d.isDirty("p")).toBe(false);
    expect(d.undo("p")).toBe(false);
  });

  test("passer à un autre programme garde le brouillon", () => {
    const d = useProgrammeDrafts();
    d.open("p");
    d.edit((x) => ({ ...x, name: "Changé" }));
    d.open("q");
    d.open("p");
    expect(d.entry!.draft.name).toBe("Changé");
    expect(d.dirty).toEqual(["p"]);
  });

  test("enregistrer envoie la version lue et des blocs, pas la semaine type", async () => {
    const d = useProgrammeDrafts();
    d.open("p");
    d.setDay("mar", main("b"));
    api.saveNote.mockResolvedValue({ ok: true, data: state("p2") });
    expect(await d.save("p")).toBe(true);
    const sent = api.saveNote.mock.calls[0][0];
    expect(sent).toMatchObject({ kind: "programme", slug: "p", base: "p1" });
    expect(JSON.stringify(sent)).not.toContain("exceptions");
    expect(d.entry!.base).toBe("p2");
  });

  test("409 : le brouillon reste, le conflit se dit", async () => {
    const d = useProgrammeDrafts();
    d.open("p");
    d.setDay("mar", main("b"));
    api.saveNote.mockResolvedValue({ ok: false, status: 409, error: "Changé ailleurs" });
    expect(await d.save("p")).toBe(false);
    expect(d.entry).toMatchObject({ conflict: true, error: null });
    expect(d.entry!.draft.plan.type.mar).toEqual(main("b"));
    expect(await d.save("p")).toBe(false);
    expect(api.saveNote).toHaveBeenCalledTimes(1);
  });

  test("la note change ailleurs : propre → relue, modifiée → conflit", () => {
    const d = useProgrammeDrafts();
    d.open("p");
    useStudioStore().apply(state("p2", "Relu"));
    expect(d.entry!.draft.name).toBe("Relu");
    d.edit((x) => ({ ...x, goal: "Autre" }));
    useStudioStore().apply(state("p3", "Encore"));
    expect(d.entry).toMatchObject({ conflict: true });
    expect(d.entry!.draft.goal).toBe("Autre");
  });

  test("un programme pas encore écrit s'efface sans appel", async () => {
    const d = useProgrammeDrafts();
    const { notes: _n, slug: _s, ...p } = programme("neuf", "Neuf", "2027-02-01");
    d.create("neuf", p as never);
    d.open("neuf");
    expect(d.isDirty("neuf")).toBe(true);
    expect(await d.remove("neuf")).toBeNull();
    expect(api.deleteNote).not.toHaveBeenCalled();
    expect(d.get("neuf")).toBeNull();
  });
});

describe("affichage", () => {
  test("programmeGroups : en cours, à venir, passés, et le brouillon neuf", () => {
    const d = useProgrammeDrafts();
    const groups = (today: string) =>
      programmeGroups(useStudioStore().state!, d.entries, d.dirty, today).map((g) => [
        g.id,
        g.rows.map((r) => r.slug),
      ]);
    expect(groups("2026-12-09")).toEqual([
      ["now", ["p"]],
      ["next", ["q"]],
    ]);
    expect(groups("2027-01-05")).toEqual([
      ["now", ["q"]],
      ["past", ["p"]],
    ]);
  });
  test("programmeGroups : un seul en cours, celui qu'un autre remplace est passé", () => {
    const s = structuredClone(state()) as NonNullable<ReturnType<typeof useStudioStore>["state"]>;
    s.studio.programmes[1]!.start = "2026-12-14";
    const groups = programmeGroups(s, {}, [], "2026-12-16");
    expect(groups.map((g) => [g.id, g.rows.map((r) => [r.slug, r.line])])).toEqual([
      ["now", [["q", "Semaine 1 sur 4"]]],
      ["past", [["p", "Remplacé le 14 déc."]]],
    ]);
  });
  test("programmeIssues : une séance disparue est dite", () => {
    const d = useProgrammeDrafts();
    d.open("p");
    const { studio } = useStudioStore().state!;
    d.setDay("mar", main("perdue"));
    expect(programmeIssues(d.entry!.draft, studio).join(" ")).toBe(
      "Mardi : une séance prévue n'existe plus.",
    );
  });
});
