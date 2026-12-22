// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref } from "vue";
import { createMemoryHistory, createRouter, RouterView, type RouteRecordRaw } from "vue-router";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import type { StudioState } from "../api";
import { DOSE_COL } from "../layout";
import type { PhoneTarget } from "../phone";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import { dropSeanceDraft, hasSeanceDraft } from "../draft";
import { studioRoutes } from "../routes";
import { LEAVE_MESSAGE } from "../useNoteEditor";
import ExerciseEditor from "./ExerciseEditor.vue";
import SeanceEditor from "./SeanceEditor.vue";

vi.mock("../api", () => ({
  getState: vi.fn(),
  saveNote: vi.fn(),
  deleteNote: vi.fn(),
  saveSeanceDraft: vi.fn(),
  seanceFromProposition: vi.fn(),
}));
const api = await import("../api");

const PATH = "data/seances/renfo-base.md";

const state: StudioState = {
  studio: {
    exercises: [
      {
        slug: "planche",
        name: "Planche",
        type: "renfo",
        zones: ["abdominaux"],
        equipment: ["matelas"],
        dose: { sets: 3, hold: 30 },
        postures: [{ image: "planche.png", label: "Position tenue" }],
        private: false,
        cues: [],
        notes: "",
      },
      {
        slug: "pont-fessier",
        name: "Pont fessier",
        type: "renfo",
        zones: ["fessiers"],
        equipment: [],
        postures: [{ image: "pont-fessier.png", label: "Bassin haut" }],
        private: false,
        cues: [],
        notes: "",
      },
    ],
    seances: [
      {
        slug: "renfo-base",
        title: "Renfo de base",
        notes: "Séance simple.",
        phases: [
          {
            title: "Échauffement",
            steps: [{ id: "marche-1", label: "Marche sur place", dose: { duration: 60 } }],
          },
          {
            title: "Corps",
            steps: [
              {
                id: "pont-1",
                slug: "pont-fessier",
                label: "Pont fessier",
                dose: { sets: 2, reps: 12, rest: 60 },
              },
            ],
          },
        ],
      },
    ],
    programmes: [],
    conseils: [],
  },
  errors: [],
  warnings: [],
  invalid: [],
  versions: { [PATH]: "v1" },
  comments: { [PATH]: false },
  propositions: [],
  journal: [],
  bundle: null,
  root: "/racine",
  materiel: { state: "absent", value: null, version: null },
  objectifs: [],
  modeles: { items: [], errors: [] },
  cibles: { sources: [], savoir: [] },
};

const Stub = { template: "<div />" };

// Démonter entre les tests : un éditeur resté monté garderait son écouteur beforeunload.
enableAutoUnmount(afterEach);

async function mountEditor(slug: string | null, initial: StudioState = state, from?: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/seances", name: "studio-seances", component: Stub },
      { path: "/studio/seances/_nouvelle", name: "studio-seance-new", component: Stub },
      { path: "/studio/seances/:slug", name: "studio-seance", component: Stub },
    ],
  });
  await router.push(slug ? `/studio/seances/${slug}` : "/studio/seances/_nouvelle");
  await router.isReady();
  const store = useStudioStore();
  store.state = structuredClone(initial);
  const w = mount(SeanceEditor, {
    props: { slug, ...(from ? { from } : {}) },
    global: { plugins: [router] },
  });
  await flushPromises();
  return { w, router };
}

const stepIds = (w: Awaited<ReturnType<typeof mountEditor>>["w"], phase: number) =>
  w
    .findAll("[data-testid=phase]")
    [phase].findAll("[data-testid=step]")
    .map((s) => s.attributes("data-step-id"));

const inputValue = (w: { element: Element }) => (w.element as HTMLInputElement).value;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.mocked(api.getState).mockResolvedValue({ ok: true, data: structuredClone(state) });
  vi.mocked(api.saveNote).mockReset();
});

describe("SeanceEditor", () => {
  test("ajout depuis le catalogue : label et dose pré-remplis", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w } = await mountEditor("renfo-base");
    const corps = () => w.findAll("[data-testid=phase]")[1];
    await corps().find("[data-action=add-from-catalogue]").trigger("click");
    await corps().find("[data-field=search]").setValue("planc");
    expect(
      corps()
        .findAll("[data-pick]")
        .map((b) => b.attributes("data-pick")),
    ).toEqual(["planche"]);
    await corps().find("[data-pick=planche]").trigger("click");

    const added = corps().findAll("[data-testid=step]")[1];
    expect(added.find("[data-testid=step-name]").text()).toBe("Planche");
    expect(added.find("[data-testid=step-details]").exists()).toBe(true);
    expect(inputValue(added.find("[data-field=sets]"))).toBe("3");
    expect(inputValue(added.find("[data-field=hold]"))).toBe("30");

    await w.find("form").trigger("submit");
    await flushPromises();
    const req = vi.mocked(api.saveNote).mock.calls[0][0];
    expect(req).toMatchObject({ kind: "seance", slug: "renfo-base", base: "v1" });
    const steps = (req.data as { phases: { steps: unknown[] }[] }).phases[1].steps;
    expect(steps[1]).toMatchObject({
      slug: "planche",
      label: "Planche",
      dose: { sets: 3, hold: 30 },
    });
    expect(req.body).toBe("Séance simple.");
  });

  test("charger puis enregistrer sans toucher : note identique, type et variantOf compris", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const legere = {
      ...structuredClone(state.studio.seances[0]!),
      slug: "renfo-leger",
      title: "Renfo léger",
      light: true,
      type: "renfo" as const,
      variantOf: "renfo-base",
    };
    const withLight = structuredClone(state);
    withLight.studio.seances.push(legere);
    withLight.versions["data/seances/renfo-leger.md"] = "v2";
    vi.mocked(api.getState).mockResolvedValue({ ok: true, data: structuredClone(withLight) });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/studio/seances/:slug", name: "studio-seance", component: Stub }],
    });
    await router.push("/studio/seances/renfo-leger");
    await router.isReady();
    useStudioStore().state = structuredClone(withLight);
    const w = mount(SeanceEditor, {
      props: { slug: "renfo-leger" },
      global: { plugins: [router] },
    });
    await flushPromises();
    await w.find("form").trigger("submit");
    await flushPromises();
    const req = vi.mocked(api.saveNote).mock.calls[0]![0];
    expect(req.data).toEqual({
      title: "Renfo léger",
      light: true,
      type: "renfo",
      variantOf: "renfo-base",
      phases: legere.phases,
    });
    expect(req.body).toBe(legere.notes);
  });

  test("descendre la dernière étape d'une phase : en tête de la suivante, id inchangé", async () => {
    const { w } = await mountEditor("renfo-base");
    await w.find("[data-step-id=marche-1] [data-action=toggle]").trigger("click");
    await w.find("[data-step-id=marche-1] [data-action=step-down]").trigger("click");
    expect(stepIds(w, 0)).toEqual([]);
    expect(stepIds(w, 1)).toEqual(["marche-1", "pont-1"]);
    expect(w.find("[data-step-id=marche-1] [data-field=id]").text()).toContain("marche-1");
  });

  test("« Remplir depuis la dose » remplit detail ; changer la dose ensuite ne le change pas", async () => {
    const { w } = await mountEditor("renfo-base");
    const step = () => w.find("[data-step-id=pont-1]");
    await step().find("[data-action=toggle]").trigger("click");
    expect(inputValue(step().find("[data-field=detail]"))).toBe("");
    await step().find("[data-action=fill-detail]").trigger("click");
    expect(inputValue(step().find("[data-field=detail]"))).toBe("2 × 12 rép. · repos 60 s");
    await step().find("[data-field=reps]").setValue("15");
    expect(inputValue(step().find("[data-field=detail]"))).toBe("2 × 12 rép. · repos 60 s");
  });

  test("422 (étape visée par un change) : message affiché, formulaire conservé", async () => {
    const error =
      "data/programmes/automne.md : blocks.1.changes.0 : étape « pont-1 » introuvable dans renfo-base";
    vi.mocked(api.saveNote).mockResolvedValue({
      ok: false,
      status: 422,
      error,
      errors: [error],
    });
    const { w, router } = await mountEditor("renfo-base");
    await w.find("[data-step-id=pont-1] [data-action=toggle]").trigger("click");
    await w.find("[data-step-id=pont-1] [data-action=remove-step]").trigger("click");
    await w.find("[data-field=title]").setValue("Renfo modifié");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.find("[role=alert]").text()).toContain("étape « pont-1 » introuvable");
    expect(inputValue(w.find("[data-field=title]"))).toBe("Renfo modifié");
    expect(w.find("[data-step-id=pont-1]").exists()).toBe(false);
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/renfo-base");
  });

  test("création : après « Annuler les modifications », le slug suit de nouveau le titre", async () => {
    const { w } = await mountEditor(null);
    await w.find("[data-field=slug]").setValue("mon-slug");
    await w.find("[data-field=title]").setValue("Pause café");
    await w
      .findAll("button")
      .find((b) => b.text() === "Annuler les modifications")!
      .trigger("click");
    await w.find("[data-field=title]").setValue("Étirements");
    expect(inputValue(w.find("[data-field=slug]"))).toBe("etirements");
  });

  test("création : le slug suit le titre, enregistrement avec base nulle", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w, router } = await mountEditor(null);
    await w.find("[data-field=title]").setValue("Pause café");
    expect(inputValue(w.find("[data-field=slug]"))).toBe("pause-cafe");
    await w.find("[data-action=add-phase]").trigger("click");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(vi.mocked(api.saveNote).mock.calls[0][0]).toMatchObject({
      kind: "seance",
      slug: "pause-cafe",
      base: null,
    });
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/pause-cafe");
  });
});

describe("SeanceEditor : dupliquer", () => {
  test("`from` : la création part d'une copie, titre « (copie) », rien d'écrasé", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w } = await mountEditor(null, state, "renfo-base");
    expect(inputValue(w.find("[data-field=title]"))).toBe("Renfo de base (copie)");
    expect(inputValue(w.find("[data-field=slug]"))).toBe("renfo-de-base-copie");
    expect(stepIds(w, 1)).toEqual(["pont-1"]);
    await w.find("form").trigger("submit");
    await flushPromises();
    const call = vi.mocked(api.saveNote).mock.calls[0]![0] as unknown as Record<string, unknown>;
    expect(call).toMatchObject({ kind: "seance", slug: "renfo-de-base-copie", base: null });
    expect(call.data).toEqual({
      title: "Renfo de base (copie)",
      phases: state.studio.seances[0]!.phases,
    });
    expect(call.body).toBe("Séance simple.");
    // La séance copiée ne bouge pas.
    expect(useStudioStore().state!.studio.seances[0]!.title).toBe("Renfo de base");
  });
});

describe("SeanceEditor : type et version courte", () => {
  /** renfo-base, plus une séance « zen » et une version courte de renfo-base. */
  const withSeances = (): StudioState => {
    const s = structuredClone(state);
    const base = s.studio.seances[0]!;
    s.studio.seances.push(
      { ...structuredClone(base), slug: "zen", title: "Zen" },
      {
        ...structuredClone(base),
        slug: "renfo-court",
        title: "Renfo court",
        variantOf: "renfo-base",
      },
    );
    s.versions["data/seances/zen.md"] = "v1";
    s.versions["data/seances/renfo-court.md"] = "v1";
    return s;
  };
  const options = (w: { findAll: (s: string) => { text: () => string }[] }, field: string) =>
    w.findAll(`select[data-field=${field}] option`).map((o) => o.text());
  const save = async (w: Awaited<ReturnType<typeof mountEditor>>["w"]) => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    await w.find("form").trigger("submit");
    await flushPromises();
    return vi.mocked(api.saveNote).mock.calls.at(-1)![0].data as Record<string, unknown>;
  };

  test("type : « — » puis les six types ; choisir puis revenir à « — »", async () => {
    const { w } = await mountEditor("renfo-base");
    expect(options(w, "type")).toEqual([
      "—",
      "Renfo",
      "Mobilité",
      "Souplesse",
      "Pause",
      "Cardio",
      "Équilibre",
    ]);
    await w.find("select[data-field=type]").setValue("mobilite");
    expect(unloadPrevented()).toBe(true);
    expect((await save(w)).type).toBe("mobilite");
    await w.find("select[data-field=type]").setValue("");
    expect("type" in (await save(w))).toBe(false);
  });

  test("« Version courte de » : « — » + bases possibles ; choisir une base l'écrit", async () => {
    const { w } = await mountEditor("zen", withSeances());
    expect(w.find("label[for=se-variant]").text()).toBe("Version courte de");
    expect(options(w, "variantOf")).toEqual(["Aucune (séance de base)", "Renfo de base"]);
    await w.find("select[data-field=variantOf]").setValue("renfo-base");
    expect((await save(w)).variantOf).toBe("renfo-base");
    await w.find("select[data-field=variantOf]").setValue("");
    expect("variantOf" in (await save(w))).toBe(false);
  });

  test("séance qui a des versions courtes : select désactivé, « Base de : … »", async () => {
    const { w } = await mountEditor("renfo-base", withSeances());
    expect(w.find("select[data-field=variantOf]").attributes("disabled")).toBeDefined();
    expect(w.text()).toContain("Base de : Renfo court");
  });

  test("modifié (garde de sortie) quand seul variantOf change", async () => {
    const { w } = await mountEditor("zen", withSeances());
    expect(unloadPrevented()).toBe(false);
    await w.find("select[data-field=variantOf]").setValue("renfo-base");
    expect(unloadPrevented()).toBe(true);
  });

  test("création : bases = toutes les séances qui ne sont pas des versions courtes", async () => {
    const { w } = await mountEditor(null, withSeances());
    expect(options(w, "variantOf")).toEqual(["Aucune (séance de base)", "Renfo de base", "Zen"]);
  });
});

/** Éditeur rendu par un RouterView : les gardes de navigation sont actives. */
async function mountRouted(slug: string | null) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/seances", name: "studio-seances", component: Stub },
      {
        path: "/studio/seances/_nouvelle",
        name: "studio-seance-new",
        component: SeanceEditor,
        props: { slug: null },
      },
      {
        path: "/studio/seances/:slug",
        name: "studio-seance",
        component: SeanceEditor,
        props: (r) => ({ slug: String(r.params.slug) }),
      },
    ],
  });
  await router.push(slug ? `/studio/seances/${slug}` : "/studio/seances/_nouvelle");
  await router.isReady();
  useStudioStore().state = structuredClone(state);
  const w = mount(RouterView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

const unloadPrevented = () => {
  const e = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
};

describe("SeanceEditor : garde de sortie", () => {
  const confirm = vi.fn();
  beforeEach(() => {
    confirm.mockReset();
    vi.stubGlobal("confirm", confirm);
  });
  afterEach(() => vi.unstubAllGlobals());

  test("modifié : confirmation ; refus → reste, accord → part", async () => {
    const { w, router } = await mountRouted("renfo-base");
    await w.find("[data-field=title]").setValue("Renfo modifié");
    expect(unloadPrevented()).toBe(true);

    confirm.mockReturnValue(false);
    await router.push("/studio/seances");
    expect(confirm).toHaveBeenCalledWith("Modifications non enregistrées. Quitter quand même ?");
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/renfo-base");

    confirm.mockReturnValue(true);
    await router.push("/studio/seances");
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances");
  });

  test("création : seul le slug tapé suffit pour la barre « Modifié » et la garde de départ", async () => {
    const { w } = await mountRouted(null);
    expect(unloadPrevented()).toBe(false);
    await w.find("[data-field=slug]").setValue("pause-cafe");
    expect(unloadPrevented()).toBe(true);
    expect(w.text()).toContain("Modifié");
  });

  test("intact : ni confirmation ni beforeunload", async () => {
    const { router } = await mountRouted("renfo-base");
    expect(unloadPrevented()).toBe(false);
    await router.push("/studio/seances");
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances");
  });

  test("après enregistrement : pas de confirmation", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w, router } = await mountRouted("renfo-base");
    await w.find("[data-field=title]").setValue("Renfo modifié");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(unloadPrevented()).toBe(false);
    await router.push("/studio/seances");
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances");
  });

  test("création enregistrée : ouverture de la nouvelle séance sans confirmation", async () => {
    const saved = structuredClone(state);
    saved.studio.seances.push({ slug: "pause-cafe", title: "Pause café", notes: "", phases: [] });
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: saved });
    const { w, router } = await mountRouted(null);
    await w.find("[data-field=title]").setValue("Pause café");
    await w.find("[data-action=add-phase]").trigger("click");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/pause-cafe");
  });

  test("échauffement après le corps : avertissement sous la phase, enregistrement toujours possible", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w } = await mountEditor("renfo-base");
    expect(w.text()).not.toContain("ordre habituel");
    await w.findAll("[data-testid=phase]")[0].find("[data-action=phase-down]").trigger("click");
    const phases = w.findAll("[data-testid=phase]");
    expect(phases[0].text()).not.toContain("ordre habituel");
    expect(phases[1].find("[role=note]").text()).toContain("ordre habituel");

    const save = w.find("[data-testid=save]");
    expect(save.attributes("disabled")).toBeUndefined();
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledTimes(1);
  });

  describe("dose invalide et phases", () => {
    const badReps = async (w: Awaited<ReturnType<typeof mountEditor>>["w"]) => {
      await w.findAll("[data-testid=phase]")[1].find("[data-field=reps]").setValue("abc");
    };
    const repsField = (w: Awaited<ReturnType<typeof mountEditor>>["w"], phase: number) =>
      w.findAll("[data-testid=phase]")[phase].find("[data-field=reps]");
    const saveDisabled = (w: Awaited<ReturnType<typeof mountEditor>>["w"]) =>
      w.find("[data-testid=save]").attributes("disabled");

    test("déplacer une autre phase : la saisie invalide suit son étape, enregistrement bloqué", async () => {
      const { w } = await mountEditor("renfo-base");
      await badReps(w);
      expect(saveDisabled(w)).toBeDefined();
      await w.findAll("[data-testid=phase]")[0].find("[data-action=phase-down]").trigger("click");
      const moved = repsField(w, 0);
      expect(inputValue(moved)).toBe("abc");
      expect(moved.attributes("aria-invalid")).toBe("true");
      expect(saveDisabled(w)).toBeDefined();
    });

    test("supprimer une autre phase : la saisie invalide reste, enregistrement bloqué", async () => {
      vi.spyOn(window, "confirm").mockReturnValue(true);
      const { w } = await mountEditor("renfo-base");
      await badReps(w);
      await w.findAll("[data-testid=phase]")[0].find("[data-action=remove-phase]").trigger("click");
      const kept = repsField(w, 0);
      expect(inputValue(kept)).toBe("abc");
      expect(kept.attributes("aria-invalid")).toBe("true");
      expect(saveDisabled(w)).toBeDefined();
    });

    test("l'uid de phase n'est jamais écrit dans la note", async () => {
      vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
      const { w } = await mountEditor("renfo-base");
      await w.findAll("[data-testid=phase]")[0].find("[data-action=phase-down]").trigger("click");
      await w.find("form").trigger("submit");
      await flushPromises();
      const req = vi.mocked(api.saveNote).mock.calls[0][0];
      expect(JSON.stringify(req.data)).not.toContain("uid");
    });
  });
});

const { studio: demo } = checkStudio(await loadStudioFiles("app/demo/studio"));

describe("SeanceEditor : séance de démo en lignes", () => {
  const demoState = (): StudioState => ({
    ...structuredClone(state),
    studio: structuredClone(demo),
    versions: { "data/seances/renfo-demo.md": "v1" },
    comments: {},
  });

  async function mountDemo() {
    vi.spyOn(studioClock, "today").mockReturnValue("2026-12-03");
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/studio/seances", name: "studio-seances", component: Stub },
        { path: "/studio/seances/:slug", name: "studio-seance", component: Stub },
        { path: "/studio/exercices/:slug", name: "studio-exercise", component: Stub },
        {
          path: "/studio/seances/:slug/exercice/:exo",
          name: "studio-seance-exercise",
          component: Stub,
        },
      ],
    });
    await router.push("/studio/seances/renfo-demo");
    await router.isReady();
    useStudioStore().state = demoState();
    const target = ref<PhoneTarget>({ kind: "accueil" });
    const w = mount(SeanceEditor, {
      props: { slug: "renfo-demo" },
      attachTo: document.body,
      global: { plugins: [router], provide: { studioPhoneTarget: target } },
    });
    await flushPromises();
    return { w, router, target };
  }
  afterEach(() => vi.restoreAllMocks());

  type Demo = Awaited<ReturnType<typeof mountDemo>>["w"];
  const row = (w: Demo, id: string) => w.get(`[data-step-id=${id}]`);
  const saveButton = (w: Demo) => w.get("[data-testid=save]");

  test("en-tête : fil, résumé, identité sur une ligne, « Plus » replié", async () => {
    const { w } = await mountDemo();
    const crumb = w.get('nav[aria-label="Fil d\'Ariane"]');
    expect(crumb.text()).toBe("Séances›Renfo démo");
    expect(crumb.findAll("a, [aria-current]").map((c) => c.text())).toEqual([
      "Séances",
      "Renfo démo",
    ]);
    expect(w.get("h1").text()).toBe("Renfo démo");
    expect(w.text()).toContain("Renfo · 3 phases · 5 exercices · dans le programme Démo");
    const ident = w.get("[data-testid=identity]");
    expect(ident.findAll("label").map((l) => l.text())).toEqual([
      "Nom",
      "Type",
      "Version courte de",
    ]);
    const plus = w.get("details[data-testid=plus]");
    expect(plus.attributes("open")).toBeUndefined();
    const summary = plus.get("summary").text();
    expect(summary).toContain("Plus");
    expect(summary).toContain("slug renfo-demo");
    expect(summary).toContain("accès rapide : non");
    expect(summary).toContain("séance légère : non");
    expect(summary).toContain("version courte : Renfo démo léger");
    expect(plus.find("[data-field=slug]").exists()).toBe(true);
    expect(plus.find("[data-field=quick]").exists()).toBe(true);
    expect(plus.find("[data-field=light]").exists()).toBe(true);
  });

  test("phases : titre, nombre d'exercices, en-têtes de colonnes, une ligne par étape", async () => {
    const { w } = await mountDemo();
    const phases = w.findAll("[data-testid=phase]");
    expect(phases).toHaveLength(3);
    expect(phases.map((p) => p.get("[data-testid=phase-count]").text())).toEqual([
      "1 exercice",
      "3 exercices",
      "1 exercice",
    ]);
    expect(
      phases[1]!
        .get("[data-testid=dose-columns]")
        .findAll("span")
        .map((c) => c.text()),
    ).toEqual(["Séries", "Rép.", "Tenue (s)", "Repos (s)", "Durée (s)", "Côté"]);
    expect(phases[1]!.findAll("[data-testid=step]")).toHaveLength(3);
    expect(phases[1]!.get("[data-testid=dose-columns]").classes()).toContain(DOSE_COL);
    expect(row(w, "marche").text()).toContain("Texte seul");
    expect(
      row(w, "gainage")
        .findAll("[data-mark]")
        .map((m) => m.text()),
    ).toContain("prudence");
    expect(row(w, "marche").find("[data-testid=step-details]").exists()).toBe(false);
  });

  test("dépli d'une étape : Jours, Statut, Texte affiché, Exercice et id, actions", async () => {
    const { w } = await mountDemo();
    await row(w, "planche").get("[data-action=toggle]").trigger("click");
    const det = row(w, "planche").get("[data-testid=step-details]");
    expect(det.text()).toContain("Tous les jours");
    expect(det.text()).toContain("Aucun");
    expect(det.text()).toContain("Remplir depuis la dose");
    expect(det.text()).toContain("id planche");
    for (const a of ["Monter", "Descendre", "Retirer"]) expect(det.text()).toContain(a);
  });

  test("durée de « Marche sur place » 1 → 2 min : barre « Modifié », « Enregistrer » plein", async () => {
    const { w } = await mountDemo();
    expect(w.text()).toContain("Aucune modification");
    expect(saveButton(w).attributes("disabled")).toBeDefined();
    expect(saveButton(w).text()).toBe("Enregistrer");
    expect(saveButton(w).attributes("data-variant")).toBeUndefined();

    await row(w, "marche").get("[data-field=duration]").setValue("120");
    expect(w.text()).toContain("Modifié");
    expect(w.text()).toContain("Marche sur place : durée 1 → 2 min");
    expect(saveButton(w).attributes("disabled")).toBeUndefined();

    await w
      .findAll("button")
      .find((b) => b.text() === "Annuler les modifications")!
      .trigger("click");
    expect(w.text()).toContain("Aucune modification");
    expect(inputValue(row(w, "marche").get("[data-field=duration]"))).toBe("60");
  });

  test("« Annuler les modifications » puis une autre modification : l'enregistrement part", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: demoState() });
    const { w } = await mountDemo();
    await row(w, "marche").get("[data-field=duration]").setValue("120");
    await w
      .findAll("button")
      .find((b) => b.text() === "Annuler les modifications")!
      .trigger("click");
    await w.get("[data-field=title]").setValue("Renfo du jeudi");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(vi.mocked(api.saveNote).mock.calls.at(-1)?.[0]).toMatchObject({
      data: { title: "Renfo du jeudi" },
    });
  });

  test("aperçu : suit le formulaire ; une étape cliquée s'ouvre et prend le focus", async () => {
    const { w, target } = await mountDemo();
    expect(target.value).toEqual({ kind: "seance", slug: "renfo-demo" });
    const phone = w.get("[data-testid=phone-frame]");
    expect(phone.text()).toContain("Renfo démo");
    await w.get("[data-field=title]").setValue("Renfo du jeudi");
    expect(w.get("[data-testid=phone-frame]").text()).toContain("Renfo du jeudi");
    expect(w.findAll("button").map((b) => b.text())).toEqual(
      expect.arrayContaining(["Liste", "Étape"]),
    );

    const pont = w
      .findAll("[data-testid=phone-step]")
      .find((b) => b.text().includes("Pont fessier"))!;
    await pont.trigger("click");
    await flushPromises();
    expect(row(w, "pont").find("[data-testid=step-details]").exists()).toBe(true);
    expect(document.activeElement).toBe(row(w, "pont").element);
  });

  test("nom d'un exercice : ouvre sa fiche en détour (titre de la séance, phase)", async () => {
    const { w, router } = await mountDemo();
    await row(w, "planche").get("[data-action=open-exercise]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("studio-seance-exercise");
    expect(router.currentRoute.value.params).toEqual({ slug: "renfo-demo", exo: "planche" });
    expect(router.currentRoute.value.query).toEqual({ titre: "Renfo démo", phase: "Corps" });
  });
});

describe("SeanceEditor : proposition de séance", () => {
  const PROP = "data/propositions/2026-12-02-gainage.md";
  const exo = (slug: string, name: string) => ({
    slug,
    name,
    type: "renfo" as const,
    zones: [],
    equipment: [],
    postures: [{ image: `${slug}.png`, label: "Départ" }],
    private: true,
    cues: [],
    notes: "",
  });
  const step = (id: string, slug?: string) => ({ id, label: id, ...(slug ? { slug } : {}) });
  const propositionSeance = {
    title: "Gainage débutant",
    phases: [
      { title: "Échauffement", steps: [step("marche")] },
      {
        title: "Corps",
        steps: [
          step("a", "planche-genoux"),
          step("b", "quadrupedie"),
          step("c"),
          step("d", "pont-fessier"),
        ],
      },
      { title: "Retour au calme", steps: [step("e")] },
    ],
  };
  const note = (status: "open" | "done" = "open") => ({
    path: PROP,
    slug: "2026-12-02-gainage",
    text: "",
    body: "",
    errors: [],
    blocking: [],
    proposition: {
      kind: "seance" as const,
      date: "2026-12-02",
      status,
      summary: "Une séance de gainage pour débuter",
      slug: "gainage-debutant",
      variantOf: undefined as string | undefined,
      sources: [],
      seance: structuredClone(propositionSeance),
    },
  });
  const propState = (n = note()): StudioState => {
    const s = structuredClone(state);
    s.studio.exercises.push(exo("planche-genoux", "Planche sur les genoux"));
    s.studio.exercises.push(exo("quadrupedie", "Quadrupédie croisée"));
    s.propositions = [n as never];
    s.versions = { ...s.versions, [PROP]: "p1" };
    return s;
  };

  async function mountProposition(initial = propState()) {
    vi.spyOn(studioClock, "today").mockReturnValue("2026-12-03");
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/studio/propositions", name: "studio-propositions", component: Stub },
        {
          path: "/studio/propositions/:slug/seance",
          name: "studio-proposition-seance",
          component: SeanceEditor,
          props: (r) => ({ slug: null, proposition: String(r.params.slug) }),
        },
        { path: "/studio/seances/:slug", name: "studio-seance", component: Stub },
        { path: "/studio/exercices/:slug", name: "studio-exercise", component: Stub },
      ],
    });
    await router.push("/studio/propositions/2026-12-02-gainage/seance");
    await router.isReady();
    useStudioStore().state = structuredClone(initial);
    const target = ref<PhoneTarget>({ kind: "accueil" });
    const w = mount(RouterView, {
      attachTo: document.body,
      global: { plugins: [router], provide: { studioPhoneTarget: target } },
    });
    await flushPromises();
    return { w, router, target };
  }
  beforeEach(() => {
    vi.mocked(api.saveSeanceDraft).mockReset();
    vi.mocked(api.seanceFromProposition).mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  type W = Awaited<ReturnType<typeof mountProposition>>["w"];
  const button = (w: W, label: string) => w.findAll("button").find((b) => b.text() === label);

  test("en-tête : fil Propositions, résumé, phrase des deux boutons ; formulaire = séance proposée", async () => {
    const { w, target } = await mountProposition();
    const crumb = w.get('nav[aria-label="Fil d\'Ariane"]');
    expect(crumb.findAll("a, [aria-current]").map((c) => c.text())).toEqual([
      "Propositions",
      "Gainage débutant",
    ]);
    expect(crumb.get("a").attributes("href")).toBe("/studio/propositions");
    expect(w.get("h1").text()).toBe("Gainage débutant");
    expect(w.text()).toContain(
      "Séance proposée par le coach le 2 décembre · 6 exercices, dont 2 nouveaux",
    );
    expect(w.text()).toContain(
      "« Accepter » enregistre la séance et la range dans Séances ; « Enregistrer » la garde en proposition, à finir plus tard.",
    );
    expect(inputValue(w.get("[data-field=title]"))).toBe("Gainage débutant");
    expect(w.findAll("[data-testid=step]")).toHaveLength(6);
    expect(inputValue(w.get("[data-field=slug]"))).toBe("gainage-debutant");
    // La séance proposée n'existe pas encore au téléphone : l'accueil reste la cible.
    expect(target.value).toEqual({ kind: "accueil" });
    expect(w.get("[data-testid=phone-frame]").text()).toContain("Gainage débutant");
  });

  test("barre : « Enregistrer » toujours en contour, « Accepter » plein", async () => {
    const { w } = await mountProposition();
    const save = button(w, "Enregistrer")!;
    const accept = button(w, "Accepter")!;
    expect(save.attributes("data-variant")).toBe("outline");
    expect(save.attributes("disabled")).toBeDefined();
    expect(accept.attributes("data-variant")).toBe("default");
    expect(accept.attributes("disabled")).toBeUndefined();
    await w.get("[data-field=title]").setValue("Gainage du matin");
    expect(button(w, "Enregistrer")!.attributes("data-variant")).toBe("outline");
    expect(button(w, "Enregistrer")!.attributes("disabled")).toBeUndefined();
  });

  test("« Enregistrer » : brouillon dans la proposition, reste sur la page", async () => {
    const n = note();
    n.proposition.seance.title = "Gainage du matin";
    const saved = propState(n);
    saved.versions[PROP] = "p2";
    vi.mocked(api.saveSeanceDraft).mockResolvedValue({ ok: true, data: saved });
    const { w, router } = await mountProposition();
    await w.get("[data-field=title]").setValue("Gainage du matin");
    await button(w, "Enregistrer")!.trigger("click");
    await flushPromises();
    expect(api.saveSeanceDraft).toHaveBeenCalledWith("2026-12-02-gainage", {
      base: "p1",
      seance: { ...propositionSeance, title: "Gainage du matin" },
    });
    expect(api.seanceFromProposition).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("studio-proposition-seance");
    expect(w.text()).toContain("Aucune modification");
  });

  test("« Accepter » : séance du formulaire, puis la séance enregistrée s'ouvre", async () => {
    vi.mocked(api.seanceFromProposition).mockResolvedValue({
      ok: true,
      data: { state: propState(note("done")), slug: "gainage-debutant" },
    });
    const confirm = vi.spyOn(window, "confirm");
    const { w, router } = await mountProposition();
    await w.get("[data-field=title]").setValue("Gainage du matin");
    await button(w, "Accepter")!.trigger("click");
    await flushPromises();
    expect(api.seanceFromProposition).toHaveBeenCalledWith("2026-12-02-gainage", {
      base: "p1",
      slug: "gainage-debutant",
      seance: { ...propositionSeance, title: "Gainage du matin" },
    });
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/gainage-debutant");
  });

  test("« Accepter » d'une variante légère : variantOf envoyé à part", async () => {
    vi.mocked(api.seanceFromProposition).mockResolvedValue({
      ok: true,
      data: { state: propState(), slug: "gainage-debutant" },
    });
    const n = note();
    n.proposition.variantOf = "renfo-base";
    const { w } = await mountProposition(propState(n));
    expect(inputValue(w.get("[data-field=variantOf]"))).toBe("renfo-base");
    await button(w, "Accepter")!.trigger("click");
    await flushPromises();
    expect(api.seanceFromProposition).toHaveBeenCalledWith("2026-12-02-gainage", {
      base: "p1",
      slug: "gainage-debutant",
      seance: propositionSeance,
      variantOf: "renfo-base",
    });
  });

  test("slug déjà pris (409 « existe déjà ») : champ slug, puis Accepter avec l'autre slug", async () => {
    vi.mocked(api.seanceFromProposition).mockResolvedValue({
      ok: false,
      status: 409,
      error: "data/seances/gainage-debutant.md : existe déjà",
    });
    const { w } = await mountProposition();
    await button(w, "Accepter")!.trigger("click");
    await flushPromises();
    expect(w.find("[data-testid=modified-banner]").exists()).toBe(false);
    expect(w.get("details[data-testid=plus]").attributes("open")).toBeDefined();
    expect(w.get("[data-testid=slug-taken]").text()).toBe(
      "data/seances/gainage-debutant.md : existe déjà",
    );
    await w.get("[data-field=slug]").setValue("gainage-debutant-2");
    vi.mocked(api.seanceFromProposition).mockResolvedValue({
      ok: true,
      data: { state: propState(), slug: "gainage-debutant-2" },
    });
    await button(w, "Accepter")!.trigger("click");
    await flushPromises();
    expect(api.seanceFromProposition).toHaveBeenLastCalledWith(
      "2026-12-02-gainage",
      expect.objectContaining({ slug: "gainage-debutant-2" }),
    );
  });

  test("slug d'une séance existante : Accepter désactivé, message sous le slug", async () => {
    const { w } = await mountProposition();
    await w.get("[data-field=slug]").setValue("renfo-base");
    expect(w.text()).toContain("Une séance « renfo-base » existe déjà.");
    expect(button(w, "Accepter")!.attributes("disabled")).toBeDefined();
  });

  test("409 de version : message de conflit, formulaire gardé", async () => {
    vi.mocked(api.saveSeanceDraft).mockResolvedValue({
      ok: false,
      status: 409,
      error: "note modifiée ailleurs, recharger",
    });
    vi.mocked(api.getState).mockResolvedValue({ ok: true, data: propState() });
    const { w } = await mountProposition();
    await w.get("[data-field=title]").setValue("Gainage du matin");
    await button(w, "Enregistrer")!.trigger("click");
    await flushPromises();
    expect(w.find("[data-testid=modified-banner]").exists()).toBe(true);
    expect(inputValue(w.get("[data-field=title]"))).toBe("Gainage du matin");
    expect(w.text()).toContain("Modifié");
  });

  test("proposition déjà traitée : ni Enregistrer ni Accepter", async () => {
    const { w } = await mountProposition(propState(note("done")));
    expect(w.text()).toContain("Proposition déjà traitée.");
    expect(button(w, "Enregistrer")).toBeUndefined();
    expect(button(w, "Accepter")).toBeUndefined();
  });
});

describe("SeanceEditor : détour vers un exercice", () => {
  // L'ancien éditeur ne sert plus qu'aux propositions : le détour se monte ici avec ses routes.
  const child = (name: string) => {
    const r = studioRoutes[0]!.children!.find((x) => x.name === name)!;
    return { name, props: (r.props as { default: unknown }).default };
  };
  const detourState = (): StudioState => {
    const s = structuredClone(state);
    s.studio.exercises.push({
      slug: "quadrupedie",
      name: "Quadrupédie croisée",
      type: "renfo",
      zones: ["dos"],
      equipment: ["matelas"],
      dose: { sets: 2, reps: 8, side: true },
      postures: [],
      private: true,
      cues: ["Dos plat, regard vers le sol"],
      notes: "",
    });
    s.studio.seances[0]!.phases[1]!.steps.push({
      id: "quadru-1",
      slug: "quadrupedie",
      label: "Quadrupédie croisée",
      dose: { sets: 2, reps: 8 },
    });
    s.versions["data/catalogue/quadrupedie.md"] = "q1";
    return s;
  };

  const confirm = vi.fn();
  beforeEach(() => {
    confirm.mockReset();
    vi.stubGlobal("confirm", confirm);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of ["seance:renfo-base", "seance:_nouvelle", "seance:_nouvelle:renfo-base"]) {
      dropSeanceDraft(key);
    }
  });

  async function mountDetour(start = "/studio/seances/renfo-base") {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/studio/exercices", name: "studio-exercises", component: Stub },
        { path: "/studio/seances", name: "studio-seances", component: Stub },
        {
          path: "/studio/seances/_nouvelle",
          name: "studio-seance-new",
          component: SeanceEditor,
          props: (r) => ({ slug: null, from: r.query.depuis ? String(r.query.depuis) : undefined }),
        },
        { ...child("studio-seance"), path: "/studio/seances/:slug", component: SeanceEditor },
        {
          ...child("studio-seance-exercise"),
          path: "/studio/seances/:slug/exercice/:exo",
          component: ExerciseEditor,
        },
      ] as RouteRecordRaw[],
    });
    await router.push(start);
    await router.isReady();
    useStudioStore().state = detourState();
    const target = ref<PhoneTarget>({ kind: "accueil" });
    const w = mount(RouterView, {
      attachTo: document.body,
      global: { plugins: [router], provide: { studioPhoneTarget: target } },
    });
    await flushPromises();
    return { w, router, target };
  }
  type W = Awaited<ReturnType<typeof mountDetour>>["w"];
  const button = (w: W, label: string) => w.findAll("button").find((b) => b.text() === label);
  const openQuadru = async (w: W) => {
    await w.get("[data-step-id=quadru-1] [data-action=open-exercise]").trigger("click");
    await flushPromises();
  };

  test("séance modifiée → « Quadrupédie croisée » : aucune confirmation, fiche de l'exercice", async () => {
    const { w, router, target } = await mountDetour();
    await w.get("[data-field=title]").setValue("Renfo modifié");
    await openQuadru(w);

    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("studio-seance-exercise");
    expect(router.currentRoute.value.params).toEqual({ slug: "renfo-base", exo: "quadrupedie" });
    const crumb = w.get('nav[aria-label="Fil d\'Ariane"]');
    expect(crumb.text()).toBe("Renfo modifié· étape Corps›Quadrupédie croisée");
    expect(crumb.get("a").text()).toBe("Renfo modifié");
    expect(w.get("h1").text()).toBe("Quadrupédie croisée");
    expect(w.text()).toContain(
      "Écrit la note de l'exercice tout de suite ; la séance s'enregistre à part.",
    );
    expect(w.get("[data-testid=phone-frame]").text()).toContain("Dos plat, regard vers le sol");
    expect(target.value).toEqual({ kind: "exercice", slug: "quadrupedie" });

    const back = button(w, "Revenir à la séance")!;
    const save = button(w, "Enregistrer l'exercice")!;
    expect(back.attributes("data-variant")).toBe("outline");
    expect(save.attributes("disabled")).toBeDefined();
    await w.get("[data-field=name]").setValue("Quadrupédie");
    expect(w.text()).toContain("Exercice modifié");
    expect(button(w, "Enregistrer l'exercice")!.attributes("data-variant")).toBe("default");
    expect(button(w, "Enregistrer l'exercice")!.attributes("disabled")).toBeUndefined();
  });

  test("« Revenir à la séance » : formulaire identique à avant le détour, barre « Modifié »", async () => {
    const { w, router } = await mountDetour();
    await w.get("[data-field=title]").setValue("Renfo modifié");
    await w.get("[data-step-id=pont-1] [data-field=reps]").setValue("15");
    await openQuadru(w);
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();

    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/renfo-base");
    expect(inputValue(w.get("[data-field=title]"))).toBe("Renfo modifié");
    expect(inputValue(w.get("[data-step-id=pont-1] [data-field=reps]"))).toBe("15");
    expect(w.text()).toContain("Modifié");
    expect(w.get("[data-testid=save]").attributes("disabled")).toBeUndefined();
  });

  test("détour avec une dose invalide : retour sale, « Enregistrer » toujours bloqué", async () => {
    const { w } = await mountDetour();
    await w.get("[data-step-id=pont-1] [data-field=reps]").setValue("abc");
    expect(w.get("[data-testid=save]").attributes("disabled")).toBeDefined();
    await openQuadru(w);
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();

    expect(w.text()).toContain("Modifié");
    expect(w.get("[data-testid=save]").attributes("disabled")).toBeDefined();
  });

  test("séance nouvelle : slug tapé, détour, retour → slug retrouvé", async () => {
    const { w, router } = await mountDetour("/studio/seances/_nouvelle?depuis=renfo-base");
    await w.get("[data-field=slug]").setValue("ma-seance");
    await openQuadru(w);
    expect(router.currentRoute.value.params).toEqual({ slug: "_nouvelle", exo: "quadrupedie" });
    expect(confirm).not.toHaveBeenCalled();
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();

    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("studio-seance-new");
    expect(inputValue(w.get("[data-field=slug]"))).toBe("ma-seance");
    expect(w.text()).toContain("Modifié");
  });

  test("séance nouvelle : dose invalide gardée au détour, « Créer » bloqué", async () => {
    const { w } = await mountDetour("/studio/seances/_nouvelle?depuis=renfo-base");
    await w.get("[data-step-id=pont-1] [data-field=reps]").setValue("abc");
    await openQuadru(w);
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=save]").attributes("disabled")).toBeDefined();
  });

  test("dupliquer : brouillon gardé sous la séance de départ, création vierge ensuite → vide", async () => {
    const { w, router } = await mountDetour("/studio/seances/_nouvelle?depuis=renfo-base");
    await w.get("[data-field=title]").setValue("Ma copie");
    await openQuadru(w);
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/_nouvelle?depuis=renfo-base");
    expect(inputValue(w.get("[data-field=title]"))).toBe("Ma copie");

    // Second détour, puis « Nouvelle séance » : le brouillon de la copie n'y entre pas.
    await openQuadru(w);
    confirm.mockReturnValue(true);
    await router.push("/studio/seances/_nouvelle");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/_nouvelle");
    expect(confirm).toHaveBeenCalled();
    expect(hasSeanceDraft("seance:_nouvelle:renfo-base")).toBe(false);
    expect(inputValue(w.get("[data-field=title]"))).toBe("");
    expect(w.findAll("[data-step-id]")).toHaveLength(0);
  });

  test("dose « 3x » : détour, retour → le champ affiche « 3x », « Enregistrer » bloqué", async () => {
    const { w } = await mountDetour();
    await w.get("[data-step-id=pont-1] [data-field=reps]").setValue("3x");
    await openQuadru(w);
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();

    const reps = w.get("[data-step-id=pont-1] [data-field=reps]");
    expect(inputValue(reps)).toBe("3x");
    expect(reps.attributes("aria-invalid")).toBe("true");
    expect(w.get("[data-testid=save]").attributes("disabled")).toBeDefined();
  });

  test("séance nouvelle : slug tapé (même que le titre), détour, retour → il ne suit plus le titre", async () => {
    const { w } = await mountDetour("/studio/seances/_nouvelle?depuis=renfo-base");
    const auto = inputValue(w.get("[data-field=slug]"));
    expect(auto).not.toBe("");
    await w.get("[data-field=slug]").setValue(auto);
    await openQuadru(w);
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();

    await w.get("[data-field=title]").setValue("Autre titre");
    expect(inputValue(w.get("[data-field=slug]"))).toBe(auto);
  });

  test("note changée pendant le détour : la séance se recharge depuis la note", async () => {
    const { w } = await mountDetour();
    await w.get("[data-field=title]").setValue("Renfo modifié");
    await openQuadru(w);
    const store = useStudioStore();
    store.state!.studio.seances[0]!.title = "Renfo changé ailleurs";
    store.state!.versions["data/seances/renfo-base.md"] = "v2";
    await button(w, "Revenir à la séance")!.trigger("click");
    await flushPromises();

    expect(inputValue(w.get("[data-field=title]"))).toBe("Renfo changé ailleurs");
    expect(w.text()).toContain("Aucune modification");
  });

  test("lien de nav « Exercices » depuis la séance modifiée : confirmation", async () => {
    const { w, router } = await mountDetour();
    await w.get("[data-field=title]").setValue("Renfo modifié");
    confirm.mockReturnValue(false);
    await router.push("/studio/exercices");
    expect(confirm).toHaveBeenCalledWith(LEAVE_MESSAGE);
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/renfo-base");
  });

  test("pendant le détour, ailleurs que la séance : confirmation, puis le brouillon est oublié", async () => {
    const { w, router } = await mountDetour();
    await w.get("[data-field=title]").setValue("Renfo modifié");
    await openQuadru(w);

    confirm.mockReturnValue(false);
    await router.push("/studio/exercices");
    expect(confirm).toHaveBeenCalledWith(LEAVE_MESSAGE);
    expect(router.currentRoute.value.name).toBe("studio-seance-exercise");

    confirm.mockReturnValue(true);
    await router.push("/studio/exercices");
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices");
    await router.push("/studio/seances/renfo-base");
    await flushPromises();
    expect(inputValue(w.get("[data-field=title]"))).toBe("Renfo de base");
    expect(w.text()).toContain("Aucune modification");
  });
});
