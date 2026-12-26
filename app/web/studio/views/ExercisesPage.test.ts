// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import type { StudioState } from "../api";
import { planState } from "../plan-fixture";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import ExercisesPage from "./ExercisesPage.vue";

let view: VueWrapper | null = null;
const today = studioClock.today;
const stub = { template: "<i/>" };
const exo = (slug: string, name: string, more: object = {}) => ({
  slug,
  name,
  type: "renfo",
  zones: ["dos", "bras", "tronc"],
  equipment: [],
  postures: [{ image: `${slug}.png`, label: "Départ" }],
  cues: [],
  notes: "",
  private: false,
  ...more,
});
const state = (regles: object[] = []): StudioState => {
  const s = planState({ regles: { items: regles, errors: [] } });
  s.studio.exercises = [
    exo("pompe-essai", "Pompes", { muscles: { principal: ["poitrine"], aide: [] } }),
    exo("planche-essai", "Planche", { muscles: { principal: ["ventre"], aide: [] } }),
  ] as never;
  return s;
};
async function open(path = "/studio/exercices") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/exercices", name: "studio-exercises", component: stub },
      { path: "/studio/exercices/:slug", name: "studio-exercise", component: stub },
      { path: "/:all(.*)*", component: stub },
    ],
  });
  await router.push(path);
  view = mount(ExercisesPage, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w: view, router };
}
const names = (w: VueWrapper) => w.findAll("[data-testid=exercise-name]").map((x) => x.text());

beforeEach(() => {
  setActivePinia(createPinia());
  studioClock.today = () => "2026-12-01";
});
afterEach(() => {
  studioClock.today = today;
  view?.unmount();
  view = null;
});

describe("ExercisesPage", () => {
  test("s'ouvre sur les exercices du plan, avec leurs jours", async () => {
    useStudioStore().apply(state());
    const { w } = await open();
    expect(names(w)).toEqual(["Pompes"]);
    expect(w.get("[data-testid=exercise-under]").text()).toBe("mar.");
    expect(w.get("[data-testid=exercise-card]").attributes("href")).toBe(
      "/studio/exercices/pompe-essai",
    );
  });

  test("« Tous » montre le reste, et l'adresse le retient", async () => {
    useStudioStore().apply(state());
    const { w, router } = await open();
    await w.get("[data-testid=scope-all]").trigger("click");
    await flushPromises();
    expect(names(w)).toEqual(["Planche", "Pompes"]);
    expect(router.currentRoute.value.query).toEqual({ tous: "1" });
  });

  test("une partie du corps filtre ; la retoucher rend tout le corps", async () => {
    useStudioStore().apply(state());
    const { w } = await open("/studio/exercices?tous=1");
    await w.get("[data-muscle=ventre]").trigger("click");
    await flushPromises();
    expect(names(w)).toEqual(["Planche"]);
    expect(w.get("[data-testid=muscle-line]").text()).toBe("Ventre · Tout le corps");
    await w.get("[data-muscle=ventre]").trigger("keydown", { key: "Enter" });
    await flushPromises();
    expect(names(w)).toHaveLength(2);
    expect(w.get("[data-testid=muscle-line]").text()).toBe("Touche une partie du corps");
  });

  test("la recherche passe outre le plan", async () => {
    useStudioStore().apply(state());
    const { w } = await open();
    await w.get("input").setValue("planc");
    await flushPromises();
    expect(names(w)).toEqual(["Planche"]);
  });

  test("rien trouvé : un bouton cherche partout", async () => {
    useStudioStore().apply(state());
    const { w } = await open("/studio/exercices?muscle=ventre");
    expect(w.text()).toContain("Aucun exercice ici.");
    await w.get("[data-testid=search-all]").trigger("click");
    await flushPromises();
    expect(names(w)).toEqual(["Planche", "Pompes"]);
  });

  test("un exercice en attente renvoie au soignant", async () => {
    useStudioStore().apply(state([{ genre: "attente", cible: "pompe-essai" }]));
    const { w } = await open();
    expect(w.get("[data-testid=exercise-under]").text()).toBe("Voir avec le soignant");
  });

  test("sans plan, tous les exercices", async () => {
    const s = state();
    s.studio.programmes = [];
    useStudioStore().apply(s);
    const { w } = await open();
    expect(names(w)).toEqual(["Planche", "Pompes"]);
    expect(w.find("[data-testid=scope-all]").exists()).toBe(false);
  });
});
