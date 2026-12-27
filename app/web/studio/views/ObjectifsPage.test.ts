// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { planState } from "../plan-fixture";
import { takeGoal } from "../plan-goal";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import ObjectifsPage from "./ObjectifsPage.vue";

const api = vi.hoisted(() => ({ getProfilNote: vi.fn(), getJournal: vi.fn() }));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

const good = (data: unknown) => ({ ok: true, data });
const note = (objectifs: object[]) =>
  good({
    name: "objectifs",
    present: true,
    version: "v1",
    text: "",
    body: "",
    data: { objectifs },
  });
const GOALS = [
  { id: "nager", texte: "nager", rang: "general", etapes: ["Un bassin", "Dix bassins"] },
  {
    id: "tenir",
    texte: "tenir le gainage",
    titre: "Tenir une minute",
    rang: "prioritaire",
    image: "haut.png",
    test: "gainage",
    exercices: ["pompe-essai", "disparu"],
    methode: [{ texte: "Doucement", jusqua: "jusqu'à 45 s" }],
    attention: "Dos plat.",
  },
];
const today = studioClock.today;
let view: VueWrapper | null = null;
let router: Router;
async function open(n = 1) {
  const component = { template: "<i/>" };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/objectifs/:n?", name: "studio-objectifs", component },
      { path: "/modifier", name: "studio-objectifs-edit", component },
      { path: "/tests", name: "studio-tests", component },
      { path: "/tests/:slug", name: "studio-test", component },
      { path: "/exercices/:slug", name: "studio-exercise", component },
      { path: "/plan/:slug", name: "studio-plan", component },
    ],
  });
  await router.push(`/objectifs/${n}`);
  view = mount(ObjectifsPage, { props: { n }, global: { plugins: [router] } });
  await flushPromises();
  return view;
}

beforeEach(() => {
  setActivePinia(createPinia());
  studioClock.today = () => "2026-12-01";
  const s = planState();
  const [e] = s.studio.exercises;
  e!.postures = [{ image: "haut.png", label: "Haut" }];
  s.studio.reperes = [{ ...s.studio.reperes![0]!, paliers: [30, 45, 60], every: 4 }] as never;
  useStudioStore().apply(s);
  api.getProfilNote.mockResolvedValue(note(GOALS));
  api.getJournal.mockResolvedValue(good({ entries: [] }));
});
afterEach(() => {
  studioClock.today = today;
  view?.unmount();
  view = null;
  takeGoal();
});

describe("ObjectifsPage", () => {
  test("les premiers d'abord ; état, chemin, prudence, méthode, exercices connus", async () => {
    const w = await open();
    expect(w.findAll("nav h2").map((h) => h.text())).toEqual(["En premier", "Ensuite"]);
    expect(w.findAll("[data-testid=goal-row] b").map((b) => b.text())).toEqual([
      "Tenir une minute",
      "nager",
    ]);
    expect(w.get("h1").text()).toBe("Tenir une minute");
    expect(w.text()).toContain("Pas mesuré");
    expect(w.findAll("[data-testid=path] li")).toHaveLength(3);
    expect(w.text()).toContain("Dos plat.");
    expect(w.text()).toContain("1. Doucement");
    expect(w.findAll("article a").map((a) => a.attributes("href"))).toEqual(
      expect.arrayContaining(["/exercices/pompe-essai"]),
    );
    expect(w.html()).not.toContain("disparu");
    expect(w.findAll("nav img")).toHaveLength(1);
  });

  test("ses tests s'ouvrent d'ici, et la liste entière aussi", async () => {
    const w = await open();
    const links = w.findAll("[data-testid=goal-tests] a");
    expect(links.map((a) => a.attributes("href"))).toContain("/tests/gainage");
    expect(w.get("[data-testid=goal-tests]").text()).toContain("Gainage");
    expect(w.get("[data-testid=all-tests]").attributes("href")).toBe("/tests");
  });

  test("les jours du plan ; le bouton ouvre le plan sur cet objectif, sans rien dans l'adresse", async () => {
    const w = await open();
    expect(w.get("[data-testid=goal-plan]").text()).toBe("Ton plan le vise.");
    expect(w.findAll("[data-testid=goal-week] > li")).toHaveLength(7);
    expect(w.get("[data-testid=goal-week]").text()).toContain("Renfo A");
    await w.get("[data-testid=see-plan]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe("/plan/plan-a");
    expect(takeGoal()).toBe("tenir");
  });

  test("sans test ni jour : dit, sans bouton vers le plan", async () => {
    const w = await open(2);
    expect(w.text()).toContain("Aucun test ne suit cet objectif");
    expect(w.text()).toContain("Dix bassins");
    expect(w.text()).toContain("Aucun jour.");
    expect(w.find("[data-testid=see-plan]").exists()).toBe(false);
  });

  test("numéro inconnu, liste vide, panne puis nouvel essai", async () => {
    expect((await open(9)).get("[role=alert]").text()).toContain("n'existe pas");
    view!.unmount();
    setActivePinia(createPinia());
    useStudioStore().apply(planState());
    api.getProfilNote.mockResolvedValueOnce(note([]));
    expect((await open()).find("[data-testid=objectifs-empty]").exists()).toBe(true);
    view!.unmount();
    api.getJournal.mockResolvedValueOnce({ ok: false, status: 500, error: "panne" });
    const w = await open();
    expect(w.get("[role=alert]").text()).toContain("panne");
    await w.get("[role=alert] button").trigger("click");
    await flushPromises();
    expect(w.find("[role=alert]").exists()).toBe(false);
  });
});
