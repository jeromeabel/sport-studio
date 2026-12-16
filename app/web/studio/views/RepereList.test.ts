// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { Repere } from "../../../domain/reperes";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import RepereList from "./RepereList.vue";

enableAutoUnmount(afterEach);
beforeEach(() => setActivePinia(createPinia()));

const r = (slug: string, over: Partial<Repere> = {}): Repere =>
  ({
    slug,
    kind: "nombre",
    label: `Test ${slug}`,
    how: [],
    every: 1,
    order: 100,
    paliers: [5, 10],
    ...over,
  }) as Repere;

async function mountList(reperes: Repere[], errors: string[] = []) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/tests/_nouveau", component: { template: "<div />" } },
      { path: "/studio/tests/:slug", component: { template: "<div />" } },
    ],
  });
  useStudioStore().state = {
    studio: { exercises: [], seances: [], programmes: [], conseils: [], reperes },
    errors,
    warnings: [],
    invalid: [],
    versions: {},
    comments: {},
    propositions: [],
    journal: [],
    bundle: null,
    root: "/r",
  } as unknown as StudioState;
  const w = mount(RepereList, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

test("groupes par partie puis « En pause », une ligne par test", async () => {
  const w = await mountList([
    r("a", { part: "force", question: "Combien de pompes ?" }),
    r("b", { part: "geste" }),
    r("c", { status: "paused" }),
  ]);
  expect(w.findAll("[data-testid=group] h2").map((h) => h.text())).toEqual([
    "Force",
    "Gestes",
    "En pause",
  ]);
  expect(w.text()).toContain("Combien de pompes ?");
  expect(w.text()).toContain("2 paliers");
});

test("pastille « Bilan de départ » et rythme", async () => {
  const w = await mountList([r("a", { depart: true, every: 2, images: ["x.png", "y.png"] })]);
  expect(w.text()).toContain("Bilan de départ · Tous les 2 semaines");
});

test("erreurs de la note affichées sur sa ligne", async () => {
  const w = await mountList([r("a")], ["data/reperes/a.md : paliers croissants attendus"]);
  expect(w.text()).toContain("1 erreur(s)");
});

test("mise en page commune : titre et « Nouveau test » en tête", async () => {
  const w = await mountList([r("a")]);
  expect(w.get("main h1").text()).toBe("Tests");
  expect(w.get("header a").attributes("href")).toBe("/studio/tests/_nouveau");
  expect(w.get("header").text()).toContain("Nouveau test");
});

test("aucun test : message", async () => {
  const w = await mountList([]);
  expect(w.text()).toContain("Aucun test.");
});
