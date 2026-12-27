// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { checkStudio } from "../../../../domain/studio";
import { loadStudioFiles } from "../../../../node/load";
import type { StudioState } from "../../api";
import { useStudioStore } from "../../store";
import ExerciseShelf from "./ExerciseShelf.vue";

const demo = checkStudio(await loadStudioFiles("app/demo/studio")).studio;
const state = (over: Partial<StudioState> = {}): StudioState => ({
  studio: structuredClone(demo),
  errors: [],
  warnings: [],
  invalid: [],
  versions: {},
  comments: {},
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
  ...over,
});
const [first, second] = [...demo.exercises].sort((a, b) => a.name.localeCompare(b.name, "fr"));

enableAutoUnmount(afterEach);
beforeEach(() => setActivePinia(createPinia()));

async function mountAt(path: string, over: Partial<StudioState> = {}) {
  const Stub = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/seances/:slug", name: "studio-seance", component: Stub },
      { path: "/studio/exercices/_nouveau", name: "studio-exercise-new", component: Stub },
      {
        path: "/studio/exercices/:slug/reglages",
        name: "studio-exercise-settings",
        component: Stub,
      },
      { path: "/studio/profil/materiel", name: "studio-materiel", component: Stub },
    ],
  });
  await router.push(path);
  useStudioStore().state = state(over);
  const w = mount(ExerciseShelf, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

describe("ExerciseShelf à côté d'un exercice ouvert seul", () => {
  test("une tuile ouvre la fiche ; celle ouverte est signalée", async () => {
    const { w, router } = await mountAt(`/studio/exercices/${first!.slug}/reglages`);
    expect(w.get("[data-testid=shelf-title]").text()).toBe("Exercices");
    const open = w.get(`[data-tile="${first!.slug}"] [data-add]`);
    expect(open.attributes("aria-current")).toBe("page");
    expect(open.attributes("aria-label")).toBe(`Ouvrir : ${first!.name}`);
    expect(w.find("[data-help]").exists()).toBe(false);
    await w.get(`[data-tile="${second!.slug}"] [data-add]`).trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe(`/studio/exercices/${second!.slug}/reglages`);
  });

  test("« Nouvel exercice » ouvre une fiche vide", async () => {
    const { w } = await mountAt(`/studio/exercices/${first!.slug}/reglages`);
    expect(w.get("[data-testid=new-exercise]").attributes("href")).toBe(
      "/studio/exercices/_nouveau",
    );
  });
});

describe("ExerciseShelf à côté d'une séance", () => {
  test("une tuile ajoute, sa fiche s'ouvre par « ? »", async () => {
    const { w } = await mountAt("/studio/seances/x");
    expect(w.get("[data-testid=shelf-title]").text()).toBe("Ajouter un exercice");
    expect(w.get(`[data-tile="${first!.slug}"] [data-add]`).attributes("aria-label")).toBe(
      `Ajouter : ${first!.name}`,
    );
    expect(w.find("[data-help]").exists()).toBe(true);
  });

  test("une note de catalogue illisible reste visible, pas celle d'une séance", async () => {
    const note = (path: string) => ({ path, text: "", errors: [`${path} : nom manquant`] });
    const { w } = await mountAt("/studio/seances/x", {
      invalid: [note("catalogue/casse.md"), note("data/seances/casse.md")] as never,
    });
    expect(w.text()).toContain("Notes illisibles");
    const notes = w.findAll("[data-testid=invalid-note]");
    expect(notes).toHaveLength(1);
    expect(notes[0]!.get("li").text()).toBe("nom manquant");
    expect(w.text()).not.toContain("casse.md");
  });
});
