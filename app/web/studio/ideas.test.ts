// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { toRaw } from "vue";
import { createPinia, setActivePinia } from "pinia";
import {
  fromWeekType,
  setDoseFrom,
  setTypeDay,
  setWeeks,
  toWeekType,
} from "../../domain/week-type";
import { useIdeas } from "./idea-actions";
import { groupIdeas, ideaKey, isOld, programmeBlockers, seanceBlockers, suiteOf } from "./ideas";
import { navGroups } from "./nav";
import { studioClock } from "./programme";
import { useProgrammeDrafts } from "./programme-drafts";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";

const api = vi.hoisted(() => ({
  saveSeanceDraft: vi.fn(),
  saveProgrammeDraft: vi.fn(),
  seanceFromProposition: vi.fn(),
  acceptProgramme: vi.fn(),
  closeProposition: vi.fn(),
  getState: vi.fn(),
}));
vi.mock("./api", () => api);

const phases = [
  { title: "Corps", steps: [{ id: "aaa", slug: "tirage", label: "Tirage", dose: { sets: 3 } }] },
];
const main = (seance: string) => ({ items: [{ seance, main: true as const }] });
const note = (slug: string, proposition: object | null, errors: string[] = []) => ({
  path: `data/propositions/${slug}.md`,
  slug,
  text: "",
  body: "",
  proposition,
  errors,
  blocking: errors,
});
const seanceP = {
  kind: "seance",
  date: "2026-12-20",
  status: "open",
  summary: "Essai",
  slug: "neuve",
  variantOf: "a",
  seance: { title: "Neuve", phases },
  sources: [],
};
const suiteP = {
  kind: "programme",
  date: "2026-12-20",
  status: "open",
  summary: "Suite",
  programme: "p",
  suite: { blocks: [{ weeks: 2, days: { lun: main("neuve") }, changes: [] }], cles: ["r"] },
  seances: ["s1"],
  repartition: [],
  sources: [],
};
const state = (propositions: object[], versions: Record<string, string> = {}) =>
  ({
    studio: {
      seances: [{ slug: "a", title: "A", phases, notes: "" }],
      exercises: [{ slug: "tirage", name: "Tirage", postures: [], equipment: [] }],
      reperes: [],
      programmes: [
        {
          slug: "p",
          name: "P",
          start: "2026-12-14",
          weeks: 2,
          goal: "",
          rules: [],
          blocks: [{ weeks: 2, days: { lun: main("a") }, changes: [] }],
          notes: "",
        },
      ],
    },
    versions: {
      "data/propositions/s1.md": "s1v",
      "data/propositions/g1.md": "g1v",
      "data/programmes/p.md": "p1",
      ...versions,
    },
    comments: {},
    invalid: [],
    objectifs: [],
    materiel: { state: "absente", value: null, version: null },
    propositions,
  }) as never;
const both = [note("s1", seanceP), note("g1", suiteP)];

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(studioClock, "today").mockReturnValue("2026-12-22");
  setActivePinia(createPinia());
  useStudioStore().apply(state(both));
});
afterEach(() => vi.useRealTimers());

test("isOld : plus de 7 jours, pas 7", () => {
  expect(isOld({ date: "2026-12-15" }, "2026-12-22")).toBe(false);
  expect(isOld({ date: "2026-12-14" }, "2026-12-22")).toBe(true);
});

describe("suiteOf", () => {
  const plan = setWeeks(
    toWeekType({
      name: "",
      start: "2026-12-14",
      weeks: 4,
      goal: "",
      rules: [],
      blocks: [{ weeks: 4, days: { lun: main("a") }, changes: [] }],
      tests: [
        { week: 1, day: "ven", repere: "r" },
        { week: 4, day: "ven", repere: "r" },
      ],
    } as never),
    4,
  );
  test("bloc à cheval coupé, sans ses doses déjà passées", () => {
    const changed = setDoseFrom(plan, { week: 2, seance: "a", step: "aaa" }, { sets: 4 });
    expect(fromWeekType(changed).blocks).toHaveLength(2);
    expect(suiteOf(changed, 3)).toEqual({
      blocks: [{ weeks: 2, days: { lun: main("a") }, changes: [] }],
      tests: [{ week: 4, day: "ven", repere: "r" }],
    });
  });
  test("bloc entier gardé avec ses doses", () => {
    const changed = setDoseFrom(plan, { week: 3, seance: "a", step: "aaa" }, { sets: 4 });
    expect(suiteOf(changed, 3).blocks[0]!.changes).toHaveLength(1);
  });
});

describe("ce qui bloque", () => {
  test("séance : matériel et exercice inconnu, avec leur rangée", () => {
    const p = {
      ...seanceP,
      variantOf: undefined,
      seance: {
        title: "N",
        phases: [{ title: "C", steps: [{ id: "aaa", slug: "rien", label: "Rien" }] }],
      },
    };
    const out = seanceBlockers(
      p as never,
      { seances: [], exercises: [], programmes: [] } as never,
      {
        aaa: ["barre"],
      },
    );
    expect(out[0]).toEqual({ step: "aaa", text: "« Rien » : il te manque barre." });
    expect(out[1]).toMatchObject({ step: "aaa", text: expect.stringContaining("introuvable") });
  });
  test("programme : une séance citée passe d'abord, le message ne porte pas le chemin", () => {
    const st = useStudioStore().state as never;
    const out = programmeBlockers("g1", suiteP as never, st, "2026-12-22");
    expect(out[0]).toEqual({ text: "Séance à regarder d'abord : « Neuve ».", idea: "s1" });
    expect(out.every((b) => !b.text.includes("data/propositions"))).toBe(true);
  });
});

describe("brouillon d'une idée", () => {
  test("séance : ouverte sous sa clé, absente des listes et des notes à enregistrer", () => {
    const d = useSeanceDrafts();
    const key = ideaKey("s1");
    expect(d.open(key)?.draft.form).toMatchObject({ title: "Neuve", variantOf: "a" });
    d.editForm(key, (f) => ({ ...f, title: "Autre" }));
    expect(d.isDirty(key)).toBe(true);
    expect(d.dirty).toEqual([]);
    expect(d.allDirty).toEqual([key]);
    const st = toRaw(useStudioStore().state!);
    const g = navGroups(st, d.entries, d.dirty, "2026-12-22");
    expect([...g.week, ...g.others].map((r) => r.slug)).toEqual(["a"]);
  });

  test("séance : écrite dans la proposition, `variantOf` à part", async () => {
    const d = useSeanceDrafts();
    const key = ideaKey("s1");
    d.open(key);
    d.editForm(key, (f) => ({ ...f, title: "Autre" }));
    const saved = { ...seanceP, seance: { title: "Autre", phases } };
    api.saveSeanceDraft.mockResolvedValue({
      ok: true,
      data: state([note("s1", saved)], { "data/propositions/s1.md": "s1w" }),
    });
    expect(await d.save(key)).toBe(true);
    const [slug, req] = api.saveSeanceDraft.mock.calls[0]!;
    expect(slug).toBe("s1");
    expect(req).toMatchObject({ base: "s1v", variantOf: "a", seance: { title: "Autre" } });
    expect(req.seance).not.toHaveProperty("variantOf");
    expect(d.get(key)).toMatchObject({ base: "s1w", conflict: false });
    expect(d.isDirty(key)).toBe(false);
  });

  test("programme : une idée ne s'écrit jamais toute seule, même page Plan ouverte", async () => {
    vi.useFakeTimers();
    try {
      const d = useProgrammeDrafts();
      d.live = true;
      d.open(ideaKey("g1"));
      d.editPlan((w) => setTypeDay(w, "mar", main("a")));
      await vi.advanceTimersByTimeAsync(5000);
      expect(api.saveProgrammeDraft).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  test("suite : semaines commencées gardées, seules les autres sont envoyées", async () => {
    const d = useProgrammeDrafts();
    const key = ideaKey("g1");
    expect(d.open(key)?.draft.plan.weeks).toBe(4);
    expect(d.idea).toMatchObject({ suite: true, fromWeek: 3 });
    expect(d.studio?.seances.map((s) => s.slug)).toEqual(["a", "neuve"]);
    d.editPlan((w) => setTypeDay(w, "mar", main("a")));
    api.saveProgrammeDraft.mockResolvedValue({ ok: false, status: 409, error: "changé" });
    await d.save(key);
    const [slug, req] = api.saveProgrammeDraft.mock.calls[0]!;
    expect(slug).toBe("g1");
    expect(req.blocks.reduce((n: number, b: { weeks: number }) => n + b.weeks, 0)).toBe(2);
    expect(req).not.toHaveProperty("complet");
    expect(d.dirty).toEqual([]);
  });
});

describe("décider", () => {
  test("« Je prends » : le brouillon est écrit, puis accepté sur sa nouvelle version", async () => {
    const d = useSeanceDrafts();
    d.open(ideaKey("s1"));
    d.editForm(ideaKey("s1"), (f) => ({ ...f, title: "Autre" }));
    api.saveSeanceDraft.mockResolvedValue({
      ok: true,
      data: state(both, { "data/propositions/s1.md": "s1w" }),
    });
    api.seanceFromProposition.mockResolvedValue({
      ok: true,
      data: { state: state([note("s1", { ...seanceP, status: "done" })]), slug: "neuve" },
    });
    expect(await useIdeas().take("s1")).toEqual({
      name: "studio-seance",
      params: { slug: "neuve" },
    });
    expect(api.seanceFromProposition).toHaveBeenCalledWith("s1", { base: "s1w", slug: "neuve" });
    expect(d.get(ideaKey("s1"))).toBeNull();
  });

  test("brouillon refusé : rien n'est accepté", async () => {
    const d = useSeanceDrafts();
    d.open(ideaKey("s1"));
    d.editForm(ideaKey("s1"), (f) => ({ ...f, title: "" }));
    api.saveSeanceDraft.mockResolvedValue({ ok: false, status: 422, error: "brouillon invalide" });
    expect(await useIdeas().take("s1")).toBeNull();
    expect(api.seanceFromProposition).not.toHaveBeenCalled();
  });

  test("nom déjà pris : un nom libre, dit en une ligne", async () => {
    const taken = both.map((n) =>
      n.slug === "s1" ? note("s1", { ...seanceP, slug: "a", variantOf: undefined }) : n,
    );
    useStudioStore().apply(state(taken));
    api.seanceFromProposition.mockResolvedValue({
      ok: true,
      data: { state: state([]), slug: "a-2" },
    });
    await useIdeas().take("s1");
    expect(api.seanceFromProposition).toHaveBeenCalledWith("s1", { base: "s1v", slug: "a-2" });
    expect(useSeanceDrafts().toast?.text).toContain("a-2");
  });

  test("suite acceptée sur la version du programme visé", async () => {
    api.acceptProgramme.mockResolvedValue({ ok: true, data: { state: state([]), slug: "p" } });
    await useIdeas().take("g1");
    expect(api.acceptProgramme).toHaveBeenCalledWith("g1", { base: "g1v", programmeBase: "p1" });
  });

  test("« Non merci » : retirée tout de suite, écrite après 6 s, annulable", async () => {
    vi.useFakeTimers();
    const ideas = useIdeas();
    api.closeProposition.mockResolvedValue({ ok: true, data: state([note("g1", suiteP)]) });
    await ideas.refuse("s1");
    expect(ideas.open.map((n) => n.slug)).toEqual(["g1"]);
    useSeanceDrafts().undoToast();
    await vi.advanceTimersByTimeAsync(7000);
    expect(api.closeProposition).not.toHaveBeenCalled();
    expect(ideas.open).toHaveLength(2);
    await ideas.refuse("s1");
    await vi.advanceTimersByTimeAsync(7000);
    expect(api.closeProposition).toHaveBeenCalledWith("s1", { base: "s1v" });
  });

  test("deux refus de suite : le premier part aussitôt", async () => {
    vi.useFakeTimers();
    const ideas = useIdeas();
    api.closeProposition.mockResolvedValue({ ok: true, data: state(both) });
    await ideas.refuse("s1");
    await ideas.refuse("g1");
    expect(api.closeProposition).toHaveBeenCalledTimes(1);
    expect(api.closeProposition).toHaveBeenCalledWith("s1", { base: "s1v" });
  });

  test("reprise pendant les 6 s : le refus tombe, le message aussi", async () => {
    vi.useFakeTimers();
    const ideas = useIdeas();
    await ideas.refuse("s1");
    ideas.stay("g1");
    expect(ideas.leaving?.slug).toBe("s1");
    ideas.stay("s1");
    expect(useSeanceDrafts().toast).toBeNull();
    await ideas.refuse("s1");
    api.seanceFromProposition.mockResolvedValue({
      ok: true,
      data: { state: state([]), slug: "neuve" },
    });
    expect(await ideas.take("s1")).not.toBeNull();
    await ideas.refuse("g1");
    await ideas.keep("g1");
    await vi.advanceTimersByTimeAsync(7000);
    expect(api.closeProposition).not.toHaveBeenCalled();
  });

  test("refus : posé sur la version qu'on avait sous les yeux", async () => {
    vi.useFakeTimers();
    const ideas = useIdeas();
    api.closeProposition.mockResolvedValue({ ok: false, status: 409, error: "changée" });
    api.getState.mockResolvedValue({ ok: true, data: state(both) });
    await ideas.refuse("s1");
    useStudioStore().apply(state(both, { "data/propositions/s1.md": "s1w" }));
    await vi.advanceTimersByTimeAsync(7000);
    expect(api.closeProposition).toHaveBeenCalledWith("s1", { base: "s1v" });
  });
});

test("idées : récentes d'abord, plus de 7 jours à part, illisibles en tête", () => {
  const idea = (slug: string, date: string | null) => ({
    slug,
    proposition: date ? { date } : null,
  });
  const { recent, old } = groupIdeas(
    [
      idea("a", "2026-12-01"),
      idea("b", "2026-12-20"),
      idea("c", null),
      idea("d", "2026-12-15"),
      idea("e", "2026-12-14"),
    ],
    "2026-12-22",
  );
  expect(recent.map((n) => n.slug)).toEqual(["c", "b", "d"]);
  expect(old.map((n) => n.slug)).toEqual(["e", "a"]);
});
