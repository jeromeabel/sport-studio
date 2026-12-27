// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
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

describe("enregistrement immédiat (page Plan)", () => {
  const ok = (version: string) => ({ ok: true, data: state(version) });
  /** Une écriture qui attend qu'on la termine. */
  const pending = () => {
    let done!: (r: unknown) => void;
    api.saveNote.mockReturnValueOnce(new Promise((resolve) => (done = resolve)));
    return (r: unknown) => done(r);
  };
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  const setup = (live = true) => {
    const d = useProgrammeDrafts();
    d.live = live;
    d.open("p");
    return d;
  };
  const withComments = (version = "p1") => ({
    ...(state(version) as object),
    comments: { [P]: true },
  });
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("deux gestes rapprochés : une seule écriture, 600 ms après le second", async () => {
    const d = setup();
    api.saveNote.mockResolvedValue(ok("p2"));
    d.setDay("mar", main("b"));
    expect(d.status("p")).toBe("saving");
    await wait(300);
    d.setDay("mer", main("b"));
    await wait(599);
    expect(api.saveNote).not.toHaveBeenCalled();
    await wait(1);
    expect(api.saveNote).toHaveBeenCalledTimes(1);
    expect(d.status("p")).toBe("saved");
  });

  test("hors de la page Plan : rien ne s'écrit sans enregistrer", async () => {
    const d = setup(false);
    d.setDay("mar", main("b"));
    await wait(5000);
    expect(api.saveNote).not.toHaveBeenCalled();
    expect(d.isDirty("p")).toBe(true);
  });

  test("quitter la page Plan n'arrête pas une écriture prévue", async () => {
    const d = setup();
    api.saveNote.mockResolvedValue(ok("p2"));
    d.setDay("mar", main("b"));
    d.live = false;
    d.open("q");
    await wait(600);
    expect(api.saveNote).toHaveBeenCalledTimes(1);
  });

  test("« Annuler » reste après l'écriture, rend l'état d'avant et l'écrit", async () => {
    const d = setup();
    const messages = useSeanceDrafts();
    api.saveNote.mockResolvedValueOnce(ok("p2")).mockResolvedValueOnce(ok("p3"));
    d.setDay("mar", main("b"), { toast: "Mardi : B." });
    await wait(600);
    expect(d.entry!.past).toHaveLength(1);
    expect(messages.toast?.text).toBe("Mardi : B.");
    messages.undoToast();
    expect(d.entry!.draft.plan.type.mar).toBeUndefined();
    await wait(600);
    expect(api.saveNote).toHaveBeenCalledTimes(2);
    expect(api.saveNote.mock.calls[1]![0]).toMatchObject({ base: "p2" });
    expect(JSON.stringify(api.saveNote.mock.calls[1]![0])).not.toContain('"mar"');
  });

  test("« Annuler » dure 8 s sur la page Plan, 6 s ailleurs", async () => {
    const d = setup();
    const messages = useSeanceDrafts();
    api.saveNote.mockResolvedValue(ok("p2"));
    d.setDay("mar", main("b"), { toast: "Mardi : B." });
    await wait(7999);
    expect(messages.toast).not.toBeNull();
    await wait(1);
    expect(messages.toast).toBeNull();
    d.live = false;
    d.setDay("mer", main("b"), { toast: "Mercredi : B." });
    await wait(6000);
    expect(messages.toast).toBeNull();
  });

  test("même réglage : rapprochés, un seul « Annuler » ; après 8 s, chacun le sien", async () => {
    const d = setup();
    api.saveNote.mockResolvedValue(ok("p2"));
    const name = (n: string) => d.edit((x) => ({ ...x, name: n }), { merge: "name" });
    name("A");
    await wait(5000);
    name("B");
    await wait(5000);
    name("C");
    expect(d.entry!.past).toHaveLength(1);
    await wait(8000);
    name("D");
    d.undo("p");
    expect(d.entry!.draft.name).toBe("C");
    d.undo("p");
    expect(d.entry!.draft.name).toBe("P");
  });

  test("refaire, même après l'écriture ; un nouveau geste l'oublie", async () => {
    const d = useProgrammeDrafts();
    d.live = true;
    d.open("p");
    api.saveNote.mockResolvedValue({ ok: true, data: state("p2") });
    d.edit((x) => ({ ...x, name: "Un" }));
    await vi.advanceTimersByTimeAsync(600);
    expect(d.canUndo("p")).toBe(true);
    d.undo("p");
    expect([d.canUndo("p"), d.canRedo("p")]).toEqual([false, true]);
    d.redo("p");
    expect(d.entry!.draft.name).toBe("Un");
    d.undo("p");
    d.edit((x) => ({ ...x, name: "Deux" }));
    expect(d.canRedo("p")).toBe(false);
  });

  test("un geste pendant l'écriture part ensuite, avec la nouvelle version", async () => {
    const d = setup();
    const done = pending();
    api.saveNote.mockResolvedValue(ok("p3"));
    d.setDay("mar", main("b"));
    await wait(600);
    d.setDay("mer", main("b"));
    await wait(1000);
    expect(api.saveNote).toHaveBeenCalledTimes(1);
    done(ok("p2"));
    await wait(0);
    expect(api.saveNote).toHaveBeenCalledTimes(2);
    expect(api.saveNote.mock.calls[1]![0]).toMatchObject({ base: "p2" });
    expect(JSON.stringify(api.saveNote.mock.calls[1]![0])).toContain('"mer"');
    d.undo("p");
    expect(d.entry!.draft.plan.type.mar).toEqual(main("b"));
    expect(d.entry!.draft.plan.type.mer).toBeUndefined();
  });

  test("flush attend l'écriture en cours, puis écrit le reste", async () => {
    const d = setup();
    const done = pending();
    api.saveNote.mockResolvedValue(ok("p3"));
    d.setDay("mar", main("b"));
    await wait(600);
    d.setDay("mer", main("b"));
    const flushed = d.flush("p");
    done(ok("p2"));
    expect(await flushed).toBe(true);
    expect(api.saveNote).toHaveBeenCalledTimes(2);
    expect(d.isDirty("p")).toBe(false);
    await wait(600);
    expect(api.saveNote).toHaveBeenCalledTimes(2);
  });

  test("échec : le brouillon reste, flush réessaie", async () => {
    const d = setup();
    api.saveNote.mockResolvedValueOnce({ ok: false, status: 500, error: "Disque plein" });
    d.setDay("mar", main("b"));
    await wait(600);
    expect(d.status("p")).toBe("error");
    expect(d.entry!.draft.plan.type.mar).toEqual(main("b"));
    await wait(5000);
    expect(api.saveNote).toHaveBeenCalledTimes(1);
    api.saveNote.mockResolvedValue(ok("p2"));
    expect(await d.flush("p")).toBe(true);
    expect(d.status("p")).toBe("saved");
  });

  test("409 : plus d'écriture avant « garder la mienne »", async () => {
    const d = setup();
    api.saveNote.mockResolvedValueOnce({ ok: false, status: 409, error: "Changé ailleurs" });
    d.setDay("mar", main("b"));
    await wait(600);
    expect(d.entry!.conflict).toBe(true);
    expect(d.status("p")).toBe("error");
    d.setDay("mer", main("b"));
    await wait(5000);
    expect(await d.flush("p")).toBe(false);
    expect(api.saveNote).toHaveBeenCalledTimes(1);
    api.getState.mockResolvedValue(ok("p5"));
    api.saveNote.mockResolvedValue(ok("p6"));
    await d.keepMine("p");
    await wait(600);
    expect(api.saveNote).toHaveBeenCalledTimes(2);
    expect(api.saveNote.mock.calls[1]![0]).toMatchObject({ base: "p5" });
  });

  test("commentaires de la note : une seule question pour trois gestes", async () => {
    useStudioStore().apply(withComments() as never);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const d = setup();
    for (const [i, day] of (["mar", "mer", "jeu"] as const).entries()) {
      api.saveNote.mockResolvedValueOnce({ ok: true, data: withComments(`p${i + 2}`) });
      d.setDay(day, main("b"));
      await wait(600);
    }
    expect(api.saveNote).toHaveBeenCalledTimes(3);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  test("commentaires de la note : refuser défait le geste, rien n'est écrit", async () => {
    useStudioStore().apply(withComments() as never);
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const d = setup();
    d.setDay("mar", main("b"), { toast: "Mardi : B." });
    await wait(600);
    expect(api.saveNote).not.toHaveBeenCalled();
    expect(d.isDirty("p")).toBe(false);
    expect(d.entry!.past).toEqual([]);
    expect(useSeanceDrafts().toast).toBeNull();
  });

  test("en quittant : écrit ce qui attend, sans poser de question", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const d = setup();
    api.saveNote.mockResolvedValue(ok("p2"));
    d.setDay("mar", main("b"));
    d.flushQuietly();
    expect(api.saveNote).toHaveBeenCalledTimes(1);
    await wait(600);
    useStudioStore().apply(withComments("p2") as never);
    d.setDay("mer", main("b"));
    d.flushQuietly();
    expect(confirm).not.toHaveBeenCalled();
    expect(d.isDirty("p")).toBe(true);
  });

  test("sans nom : rien n'est écrit, l'erreur se dit", async () => {
    const d = setup();
    d.edit((x) => ({ ...x, name: " " }));
    await wait(600);
    expect(api.saveNote).not.toHaveBeenCalled();
    expect(d.entry!.error).toBe("Donne un nom au programme.");
    expect(d.status("p")).toBe("error");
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
