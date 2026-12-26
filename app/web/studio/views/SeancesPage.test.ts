// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { planState } from "../plan-fixture";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import SeancesPage from "./SeancesPage.vue";

let view: VueWrapper | null = null;
const today = studioClock.today;
async function open() {
  const stub = { template: "<i/>" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/seances", name: "studio-seances", component: stub },
      { path: "/studio/seances/:slug", name: "studio-seance", component: stub },
      { path: "/studio/plan/:slug", name: "studio-plan", component: stub },
      { path: "/:all(.*)*", component: stub },
    ],
  });
  await router.push("/studio/seances");
  view = mount(SeancesPage, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return view;
}
const texts = (w: VueWrapper, selector: string) => w.findAll(selector).map((x) => x.text());

beforeEach(() => {
  setActivePinia(createPinia());
  studioClock.today = () => "2026-12-01";
});
afterEach(() => {
  studioClock.today = today;
  view?.unmount();
  view = null;
});

describe("SeancesPage", () => {
  test("les séances du plan dans l'ordre des jours, la quotidienne en dernier", async () => {
    useStudioStore().apply(planState());
    const w = await open();
    expect(texts(w, "h2")).toEqual(["Dans ton plan"]);
    expect(texts(w, "[data-testid=seance-name]")).toEqual(["Renfo A", "Marche", "Chaque jour"]);
    expect(texts(w, "[data-testid=seance-when]")).toEqual(["Mardi", "Jeudi", "Chaque jour"]);
    expect(w.findAll("[data-testid=seance-about]")[0]!.text()).toMatch(/^Force · \d+ min$/);
  });

  test("une séance ouvre sa page, une activité son jour dans le plan", async () => {
    useStudioStore().apply(planState());
    const w = await open();
    expect(w.findAll("[data-testid=seance-card]").map((a) => a.attributes("href"))).toEqual([
      "/studio/seances/renfo-a",
      "/studio/plan/plan-a?volet=jour&semaine=1&jour=jeudi",
      "/studio/seances/chaque-jour",
    ]);
  });

  test("les séances qui ne sont pas dans le plan restent à part", async () => {
    const state = planState();
    const extra = { ...state.studio.seances[0]!, slug: "en-reserve", title: "En réserve" };
    useStudioStore().apply({
      ...state,
      studio: { ...state.studio, seances: [...state.studio.seances, extra] },
    });
    const w = await open();
    expect(texts(w, "h2")).toEqual(["Dans ton plan", "Hors du plan"]);
    expect(texts(w, "section:last-of-type [data-testid=seance-name]")).toEqual(["En réserve"]);
  });

  test("sans plan, une seule liste sans titre de groupe", async () => {
    const state = planState();
    useStudioStore().apply({ ...state, studio: { ...state.studio, programmes: [] } });
    const w = await open();
    expect(w.findAll("h2")).toHaveLength(0);
    expect(w.findAll("[data-testid=seance-card]")).toHaveLength(2);
    expect(w.find("[data-testid=seance-when]").exists()).toBe(false);
  });

  test("un bilan se dit « Tests », sans couleur d'effort", async () => {
    const state = planState();
    const bilan = {
      ...state.studio.seances[0]!,
      slug: "bilan-essai",
      title: "Bilan",
      phases: [{ title: "Corps", steps: [{ id: "te0001", repere: "test-essai", label: "Test" }] }],
    };
    useStudioStore().apply({
      ...state,
      studio: { ...state.studio, seances: [...state.studio.seances, bilan as never] },
    });
    const w = await open();
    expect(texts(w, "section:last-of-type [data-testid=seance-about]")[0]).toMatch(/^Tests · /);
  });

  test("sans séance, la page le dit", async () => {
    const state = planState();
    useStudioStore().apply({
      ...state,
      studio: { ...state.studio, programmes: [], seances: [] },
    });
    expect((await open()).text()).toContain("Pas encore de séance.");
  });

  test("une note de séance illisible se dit au-dessus de la liste", async () => {
    useStudioStore().apply(
      planState({
        invalid: [{ path: "data/seances/cassee.md", text: "", errors: ["phases manque"] }],
      }),
    );
    expect((await open()).text()).toContain("cassee");
  });
});
