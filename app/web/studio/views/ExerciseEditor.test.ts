// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import type { StudioState } from "../api";
import type { PhoneTarget } from "../phone";
import { useStudioStore } from "../store";
import ExerciseEditor from "./ExerciseEditor.vue";

vi.mock("../api", () => ({
  getState: vi.fn(),
  saveNote: vi.fn(),
  createExercise: vi.fn(),
  uploadImage: vi.fn(),
  deleteNote: vi.fn(),
  publish: vi.fn(),
}));
const api = await import("../api");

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
        cues: ["Corps aligné"],
        notes: "",
      },
    ],
    seances: [],
    programmes: [],
    conseils: [],
  },
  errors: [],
  warnings: [],
  invalid: [],
  versions: { "catalogue/planche.md": "v1" },
  comments: { "catalogue/planche.md": false },
  propositions: [],
  journal: [],
  bundle: null,
  unsent: null,
  root: "/racine",
  materiel: { state: "absent", value: null, version: null },
  objectifs: [],
  modeles: { items: [], errors: [] },
  regles: { items: [], errors: [] },
  cibles: { sources: [], savoir: [] },
};

const Stub = { template: "<div />" };
const demo = checkStudio(await loadStudioFiles("app/demo/studio")).studio;

// Démonter entre les tests : un éditeur resté monté garderait son écouteur beforeunload.
enableAutoUnmount(afterEach);

async function mountEditor(
  slug: string | null,
  initial: StudioState = state,
  phoneTarget = ref<PhoneTarget>({ kind: "accueil" }),
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/exercices", name: "studio-exercises", component: Stub },
      { path: "/studio/exercices/_nouveau", name: "studio-exercise-new", component: Stub },
      { path: "/studio/exercices/:slug", name: "studio-exercise", component: Stub },
    ],
  });
  await router.push(slug ? `/studio/exercices/${slug}` : "/studio/exercices/_nouveau");
  await router.isReady();
  const store = useStudioStore();
  store.state = structuredClone(initial);
  const w = mount(ExerciseEditor, {
    props: { slug },
    global: { plugins: [router], provide: { studioPhoneTarget: phoneTarget } },
  });
  await flushPromises();
  return { w, router };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.mocked(api.getState).mockResolvedValue({ ok: true, data: structuredClone(state) });
});

describe("ExerciseEditor", () => {
  test("création : le slug suit le nom", async () => {
    const { w } = await mountEditor(null);
    await w.find("[data-field=name]").setValue("Pont fessier à une jambe");
    expect((w.find("[data-field=slug]").element as HTMLInputElement).value).toBe(
      "pont-fessier-a-une-jambe",
    );
  });

  test("note absente : « introuvable » ne retient pas sur la page", async () => {
    const { w, router } = await mountEditor("disparu");
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    await router.push("/studio/exercices");
    expect(ask).not.toHaveBeenCalled();
    expect(w.find("[data-testid=save]").exists()).toBe(false);
  });

  test("édition : le formulaire reprend l'exercice et le slug est figé", async () => {
    const { w } = await mountEditor("planche");
    expect((w.find("[data-field=name]").element as HTMLInputElement).value).toBe("Planche");
    expect(w.find("[data-field=slug]").attributes("readonly")).toBeDefined();
  });

  test("409 : bandeau « modifiée ailleurs », pas de navigation", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({
      ok: false,
      status: 409,
      error: "note modifiée ailleurs, recharger",
    });
    const { w, router } = await mountEditor("planche");
    await w.find("[data-field=name]").setValue("Planche haute");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(vi.mocked(api.saveNote).mock.calls[0][0]).toMatchObject({
      kind: "exercise",
      slug: "planche",
      base: "v1",
      cues: ["Corps aligné"],
    });
    expect(w.find("[data-testid=modified-banner]").text()).toContain("modifiée ailleurs");
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices/planche");
  });

  test("422 fields.name : erreur sous le champ", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({
      ok: false,
      status: 422,
      error: "catalogue/planche.md : note invalide",
      fields: { name: "texte attendu" },
    });
    const { w } = await mountEditor("planche");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.find("[data-error=name]").text()).toContain("texte attendu");
  });

  test("une erreur ouvre son groupe, qui reste ouvert au nouvel essai", async () => {
    vi.mocked(api.saveNote).mockResolvedValueOnce({
      ok: false,
      status: 422,
      error: "note invalide",
      fields: { muscles: "un muscle principal au moins" },
    });
    const { w } = await mountEditor("planche");
    const group = () => w.get<HTMLDetailsElement>("[data-testid=group]").element;
    expect(group().open).toBe(false);
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(group().open).toBe(true);
    vi.mocked(api.saveNote).mockResolvedValueOnce({ ok: false, status: 500, error: "non" });
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.find("[data-error=muscles]").exists()).toBe(false);
    expect(group().open).toBe(true);
  });

  test("suppression refusée : message listant les séances", async () => {
    vi.stubGlobal("confirm", () => true);
    vi.mocked(api.deleteNote).mockResolvedValue({
      ok: false,
      status: 422,
      error: "exercice utilisé par : renfo-base",
      usedBy: ["renfo-base", "bureau"],
    });
    const { w, router } = await mountEditor("planche");
    await w.find("[data-testid=delete]").trigger("click");
    await flushPromises();
    expect(w.find("[role=alert]").text()).toContain("renfo-base, bureau");
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices/planche");
  });

  test("posture « Descendre » : déplace de +1, désactivé sur la dernière", async () => {
    const two = structuredClone(state);
    two.studio.exercises[0].postures.push({ image: "planche-2.png", label: "Bras tendus" });
    const { w } = await mountEditor("planche", two);
    const labels = () =>
      w.findAll("[data-testid=posture] input").map((i) => (i.element as HTMLInputElement).value);
    expect(labels()).toEqual(["Position tenue", "Bras tendus"]);
    const down = () => w.findAll("[data-action=posture-down]");
    expect(down()[1]!.attributes("disabled")).toBeDefined();
    expect(down()[0]!.attributes("disabled")).toBeUndefined();
    await down()[0]!.trigger("click");
    expect(labels()).toEqual(["Bras tendus", "Position tenue"]);
  });

  test("dose invalide en saisie = formulaire modifié : note changée ailleurs → bandeau", async () => {
    const { w } = await mountEditor("planche");
    await w.find("[data-field=reps]").setValue("12-8");
    const next = structuredClone(state);
    next.studio.exercises[0].name = "Planche (Obsidian)";
    next.versions["catalogue/planche.md"] = "v2";
    useStudioStore().apply(next);
    await flushPromises();
    expect(w.find("[data-testid=modified-banner]").exists()).toBe(true);
    expect((w.find("[data-field=reps]").element as HTMLInputElement).value).toBe("12-8");
  });
});

describe("ExerciseEditor : geste, muscles, articulations", () => {
  type Wrapper = Awaited<ReturnType<typeof mountEditor>>["w"];
  const box = (w: Wrapper, field: string, value: string) =>
    w.get<HTMLInputElement>(`[data-field=${field}] input[value=${value}]`);
  const rich = () => {
    const s = structuredClone(state);
    Object.assign(s.studio.exercises[0]!, {
      movement: "tronc-face",
      muscles: { principal: ["ventre"], aide: ["epaules"] },
      joints: ["epaules"],
    });
    return s;
  };
  async function saved(w: Wrapper) {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    await w.find("form").trigger("submit");
    await flushPromises();
    return vi.mocked(api.saveNote).mock.calls.at(-1)![0] as { data: Record<string, unknown> };
  }

  test("note enrichie : champs repris, et gardés quand on change autre chose", async () => {
    const { w } = await mountEditor("planche", rich());
    expect(w.text()).toContain("Aucune modification");
    expect(w.get<HTMLSelectElement>("[data-field=movement]").element.value).toBe("tronc-face");
    expect(box(w, "principal", "ventre").element.checked).toBe(true);
    await w.get("[data-field=name]").setValue("Planche haute");
    expect((await saved(w)).data).toMatchObject({
      movement: "tronc-face",
      muscles: { principal: ["ventre"], aide: ["epaules"] },
      joints: ["epaules"],
    });
  });

  test("note sans ces champs : rien n'est écrit", async () => {
    const { w } = await mountEditor("planche");
    await w.get("[data-field=name]").setValue("Planche haute");
    const { data } = await saved(w);
    for (const key of ["movement", "muscles", "joints"]) expect(data).not.toHaveProperty(key);
  });

  test("« Il faut » : gardé quand on change autre chose, modifiable, absent si vide", async () => {
    const s = structuredClone(state);
    s.studio.exercises[0]!.needs = ["porte"];
    const { w } = await mountEditor("planche", s);
    expect(w.text()).toContain("Aucune modification");
    await w.get("[data-field=name]").setValue("Planche haute");
    expect((await saved(w)).data).toMatchObject({ needs: ["porte"] });
    const other = (await mountEditor("planche")).w;
    await box(other, "needs", "barre").setValue(true);
    expect((await saved(other)).data).toMatchObject({ needs: ["barre"] });
    await box(other, "needs", "barre").setValue(false);
    expect((await saved(other)).data).not.toHaveProperty("needs");
  });

  test("saisie des trois choix", async () => {
    const { w } = await mountEditor("planche");
    await w.get("[data-field=movement]").setValue("tronc-face");
    await box(w, "principal", "ventre").setValue(true);
    await box(w, "aide", "bras").setValue(true);
    await box(w, "joints", "poignets").setValue(true);
    expect((await saved(w)).data).toMatchObject({
      movement: "tronc-face",
      muscles: { principal: ["ventre"], aide: ["bras"] },
      joints: ["poignets"],
    });
  });

  test("un muscle d'un côté est désactivé de l'autre ; 3 principaux au plus", async () => {
    const { w } = await mountEditor("planche");
    await box(w, "principal", "ventre").setValue(true);
    expect(box(w, "aide", "ventre").element.disabled).toBe(true);
    await box(w, "principal", "bras").setValue(true);
    await box(w, "principal", "epaules").setValue(true);
    expect(box(w, "principal", "flancs").element.disabled).toBe(true);
    expect(box(w, "principal", "bras").element.disabled).toBe(false);
  });

  test("geste : caché et non écrit hors renfo", async () => {
    const { w } = await mountEditor("planche", rich());
    await w.get("#ex-type").setValue("mobilite");
    expect(w.find("[data-field=movement]").exists()).toBe(false);
    expect((await saved(w)).data).not.toHaveProperty("movement");
  });

  test("422 sur les muscles : erreur sous le champ", async () => {
    const { w } = await mountEditor("planche");
    await box(w, "aide", "bras").setValue(true);
    vi.mocked(api.saveNote).mockResolvedValue({
      ok: false,
      status: 422,
      error: "note invalide",
      fields: { "muscles.principal": "au moins un muscle principal" },
    });
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(w.get("[data-error=muscles]").text()).toContain("au moins un muscle principal");
  });
});

describe("ExerciseEditor : fiche", () => {
  const demoState: StudioState = {
    ...state,
    studio: demo,
    versions: { "catalogue/planche.md": "v1" },
    comments: {},
  };
  const button = (w: Awaited<ReturnType<typeof mountEditor>>["w"], label: string) =>
    w.findAll("button").find((b) => b.text() === label)!;

  test("fil « Exercices › Planche › Tous les réglages », partage et chemin, sections", async () => {
    const { w } = await mountEditor("planche");
    const crumb = w.get('nav[aria-label="Fil d\'Ariane"]');
    expect(crumb.text()).toBe("Exercices›Planche›Tous les réglages");
    expect(crumb.findAll("a").map((a) => a.attributes("href"))).toEqual([
      "/studio/exercices",
      "/studio/exercices/planche",
    ]);
    expect(w.get("h1").text()).toBe("Planche");
    expect(w.text()).toContain("Public");
    expect(w.text()).not.toContain("catalogue/");
    expect(w.text()).not.toContain("← Exercices");
    expect(w.findAll("h2").map((h) => h.text())).toEqual([
      "Identité",
      "Corps",
      "Dose par défaut",
      "Postures",
      "Consignes",
      "Références",
      "Utilisé dans",
      "Aperçu téléphone",
    ]);
    expect(w.text()).toContain("la séance peut la changer");
    expect(w.text()).toContain("3 × 30 s");
  });

  test("ouverte : la cible du téléphone est l'exercice", async () => {
    const target = ref<PhoneTarget>({ kind: "accueil" });
    await mountEditor("planche", state, target);
    expect(target.value).toEqual({ kind: "exercice", slug: "planche" });
  });

  test("sans image : « Aucune image. Déposer un PNG, ou pnpm exo:image. »", async () => {
    const missing = structuredClone(state);
    missing.errors = [
      "catalogue/planche.md : postures.0.image : catalogue/planche.png introuvable",
    ];
    const { w } = await mountEditor("planche", missing);
    expect(w.text()).toContain("Aucune image. Déposer un PNG, ou pnpm exo:image.");
    const { w: ok } = await mountEditor("planche");
    expect(ok.text()).not.toContain("Aucune image.");
  });

  test("« Utilisé dans » : séances, programme, conseil ; suppression refusée", async () => {
    const { w } = await mountEditor("planche", demoState);
    const used = w.get("[data-testid=usage]");
    expect(used.text()).toContain("Renfo démo");
    expect(used.text()).toContain("Corps");
    expect(used.text()).toContain("2 × 30 s, repos 60 s");
    expect(used.find('a[href="/studio/seances/renfo-demo"]').exists()).toBe(true);
    expect(used.text()).toContain(
      "Démo : lundi et jeudi, semaines 1 à 4 ; samedi, semaines 1 et 2",
    );
    expect(used.text()).toContain("Conseil");
    expect(w.text()).toContain("Utilisé : la suppression est refusée.");
    expect(button(w, "Supprimer").attributes("disabled")).toBeDefined();
  });

  test("inutilisé : « Utilisé nulle part. », « Supprimer » actif", async () => {
    const { w } = await mountEditor("planche");
    expect(w.get("[data-testid=usage]").text()).toContain("Utilisé nulle part.");
    expect(w.text()).not.toContain("la suppression est refusée");
    expect(button(w, "Supprimer").attributes("disabled")).toBeUndefined();
  });

  test("barre : « Aucune modification », puis « Modifié » et le résumé des changements", async () => {
    const { w } = await mountEditor("planche");
    expect(w.text()).toContain("Aucune modification");
    expect(button(w, "Enregistrer").attributes("disabled")).toBeDefined();
    await w.get("[data-field=name]").setValue("Planche haute");
    const bar = w.get("[role=status]");
    expect(bar.text()).toContain("Modifié");
    expect(bar.text()).toContain("Nom : Planche → Planche haute");
    expect(button(w, "Enregistrer").attributes("disabled")).toBeUndefined();
    await button(w, "Annuler les modifications").trigger("click");
    expect(w.text()).toContain("Aucune modification");
  });
});

async function mountRouted(slug: string | null, initial: StudioState = state) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/exercices", name: "studio-exercises", component: Stub },
      {
        path: "/studio/exercices/_nouveau",
        name: "studio-exercise-new",
        component: ExerciseEditor,
        props: { slug: null },
      },
      {
        path: "/studio/exercices/:slug",
        name: "studio-exercise",
        component: ExerciseEditor,
        props: (r) => ({ slug: String(r.params.slug) }),
      },
    ],
  });
  await router.push(slug ? `/studio/exercices/${slug}` : "/studio/exercices/_nouveau");
  await router.isReady();
  useStudioStore().state = structuredClone(initial);
  const w = mount(RouterView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

describe("ExerciseEditor : garde de sortie", () => {
  const confirm = vi.fn();
  beforeEach(() => {
    confirm.mockReset();
    vi.stubGlobal("confirm", confirm);
  });
  afterEach(() => vi.unstubAllGlobals());

  test("dose invalide en saisie : confirmation, refus → reste", async () => {
    const { w, router } = await mountRouted("planche");
    await w.find("[data-field=reps]").setValue("12-8");
    confirm.mockReturnValue(false);
    await router.push("/studio/exercices");
    expect(confirm).toHaveBeenCalledWith("Modifications non enregistrées. Quitter quand même ?");
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices/planche");
  });

  test("dose ressaisie à l'identique (ordre des clés différent) : pas de confirmation", async () => {
    const reordered = structuredClone(state);
    reordered.studio.exercises[0].dose = { hold: 30, sets: 3 };
    const { w, router } = await mountRouted("planche", reordered);
    await w.find("[data-field=sets]").setValue("4");
    await w.find("[data-field=sets]").setValue("3");
    await router.push("/studio/exercices");
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices");
  });

  test("création enregistrée : ouverture de l'exercice sans confirmation", async () => {
    const saved = structuredClone(state);
    saved.studio.exercises.push({ ...saved.studio.exercises[0], slug: "pont", name: "Pont" });
    vi.mocked(api.createExercise).mockResolvedValue({ ok: true, data: saved });
    const { w, router } = await mountRouted(null);
    await w.find("[data-field=name]").setValue("Pont");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices/pont");
  });
});

describe("ExerciseEditor : détour depuis une séance", () => {
  async function mountFrom(kind: "seance" | "proposition") {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/studio/exercices", name: "studio-exercises", component: Stub },
        { path: "/studio/seances/:slug", name: "studio-seance", component: Stub },
        {
          path: "/studio/propositions/:slug",
          name: "studio-proposition",
          component: Stub,
        },
        { path: "/studio/:rest(.*)*", name: "detour", component: Stub },
      ],
    });
    await router.push("/studio/seances/gainage/exercice/planche");
    await router.isReady();
    useStudioStore().state = structuredClone(state);
    const from = { kind, slug: "gainage", title: "Gainage débutant", phase: "Corps" };
    const w = mount(ExerciseEditor, {
      props: { slug: "planche", from },
      attachTo: document.body,
      global: { plugins: [router] },
    });
    await flushPromises();
    return { w, router };
  }
  const button = (w: { findAll: (s: string) => { text(): string }[] }, label: string) =>
    w.findAll("button").find((b) => b.text() === label) as never as ReturnType<
      Awaited<ReturnType<typeof mountFrom>>["w"]["get"]
    >;

  test("fil vers la séance, barre propre : « Aucune modification », « Enregistrer l'exercice » désactivé", async () => {
    const { w } = await mountFrom("seance");
    const crumb = w.get('nav[aria-label="Fil d\'Ariane"]');
    expect(crumb.get("a").attributes("href")).toBe("/studio/seances/gainage");
    expect(crumb.text()).toBe("Gainage débutant· étape Corps›Planche");
    expect(w.text()).toContain("Aucune modification");
    expect(w.text()).not.toContain("← Exercices");
    expect(button(w, "Enregistrer l'exercice").attributes("disabled")).toBeDefined();
  });

  test("« Enregistrer l'exercice » écrit la note de l'exercice et reste sur la fiche", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w, router } = await mountFrom("seance");
    await w.get("[data-field=name]").setValue("Planche haute");
    await button(w, "Enregistrer l'exercice").trigger("click");
    await flushPromises();
    expect(vi.mocked(api.saveNote).mock.calls.at(-1)?.[0]).toMatchObject({
      kind: "exercise",
      slug: "planche",
      data: { name: "Planche haute" },
    });
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/gainage/exercice/planche");
  });

  test("barre du détour : « Exercice modifié » et le résumé des changements", async () => {
    const { w } = await mountFrom("seance");
    await w.get("[data-field=name]").setValue("Planche haute");
    const bar = w.get("[role=status]");
    expect(bar.text()).toContain("Exercice modifié");
    expect(bar.text()).toContain("Nom : Planche → Planche haute");
  });

  test("détour : pas de liste des exercices", async () => {
    const { w } = await mountFrom("seance");
    expect(w.find("[data-testid=exercises]").exists()).toBe(false);
  });

  test("proposition : « Revenir à la séance » rouvre la proposition dans l'éditeur", async () => {
    const { w, router } = await mountFrom("proposition");
    expect(w.get('nav[aria-label="Fil d\'Ariane"] a').attributes("href")).toBe(
      "/studio/propositions/gainage",
    );
    await button(w, "Revenir à la séance").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/studio/propositions/gainage");
  });
});

const advanced = (w: Awaited<ReturnType<typeof mountEditor>>["w"]) =>
  (w.get("[data-testid=advanced]").element as HTMLDetailsElement).open;

describe("ExerciseEditor : lire d'abord", () => {
  test("nom du fichier replié ; une erreur ouvre « Avancé »", async () => {
    const { w } = await mountEditor(null);
    expect(advanced(w)).toBe(false);
    await w.find("[data-field=name]").setValue("Pont");
    expect(advanced(w)).toBe(false);
    await w.find("[data-field=slug]").setValue("Pont !");
    expect(advanced(w)).toBe(true);
    expect(w.get("[data-testid=advanced]").text()).toContain("a-z, 0-9");
  });

  test("un nom sans lettre ni chiffre : l'erreur se voit", async () => {
    const { w } = await mountEditor(null);
    await w.find("[data-field=name]").setValue("!!!");
    expect(advanced(w)).toBe(true);
  });

  test("nom de fichier refusé à l'écriture : « Avancé » s'ouvre sur le message", async () => {
    vi.mocked(api.createExercise).mockResolvedValue({
      ok: false,
      status: 422,
      error: "refusé",
      fields: { slug: "déjà pris" },
    });
    const { w } = await mountEditor(null);
    await w.find("[data-field=name]").setValue("Pont");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(advanced(w)).toBe(true);
    expect(w.get("[data-testid=advanced]").text()).toContain("déjà pris");
  });

  test("« Visible par moi seul » ; groupes repliés et comptés", async () => {
    const { w } = await mountEditor(null);
    expect(w.text()).toContain("Visible par moi seul");
    expect(w.text()).not.toContain("data/");
    const groups = w.findAll("[data-testid=group]");
    expect(groups).toHaveLength(5);
    expect(groups.every((g) => !(g.element as HTMLDetailsElement).open)).toBe(true);
    expect(groups[2]!.get("summary").text()).toContain("aucun");
    await groups[2]!.findAll("input")[0]!.setValue(true);
    expect(groups[2]!.get("summary").text()).toContain("1 : ");
  });
});
