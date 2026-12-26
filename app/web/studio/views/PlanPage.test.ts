// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { useProgrammeDrafts } from "../programme-drafts";
import { PLAN_PATH, planState } from "../plan-fixture";
import { useStudioStore } from "../store";
import PlanPage from "./PlanPage.vue";

const api = vi.hoisted(() => ({ getState: vi.fn(), saveNote: vi.fn(), getProfilNote: vi.fn() }));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

let view: VueWrapper | null = null;
let router: Router;
async function open(path = "/studio/plan/plan-a") {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/plan/:slug", name: "studio-plan", component: { template: "<i/>" } },
      { path: "/:all(.*)*", component: { template: "<i/>" } },
    ],
  });
  await router.push(path);
  view = mount(PlanPage, {
    props: { slug: String(router.currentRoute.value.params.slug) },
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
  return view;
}
const query = () => router.currentRoute.value.query;
const escape = async () => {
  document.activeElement!.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
  );
  await flushPromises();
};
const button = (w: VueWrapper, text: string) =>
  w.findAll("button").find((b) => b.text().startsWith(text))!;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  api.getProfilNote.mockResolvedValue({
    ok: true,
    data: {
      name: "objectifs",
      version: "o1",
      body: "",
      data: {
        objectifs: [
          { id: "tenir", texte: "Tenir la planche", rang: "prioritaire" },
          { id: "nager", texte: "Nager", rang: "general" },
        ],
      },
    },
  });
  useStudioStore().apply(planState());
});
afterEach(() => {
  view?.unmount();
  view = null;
});

describe("PlanPage", () => {
  test("un objectif se montre par son nom court", async () => {
    api.getProfilNote.mockResolvedValue({
      ok: true,
      data: {
        name: "objectifs",
        version: "o1",
        body: "",
        data: {
          objectifs: [
            { id: "tenir", texte: "Tenir la planche", court: "Planche", rang: "prioritaire" },
          ],
        },
      },
    });
    const w = await open("/studio/plan/plan-a?volet=reglages");
    expect(w.text()).toContain("Planche");
    expect(w.text()).not.toContain("Tenir la planche");
  });

  // Une classe de la page posée sur la grille lui donnerait aussi ses marges.
  test("volet ouvert : la marge du volet ne va qu'à la page", async () => {
    const w = await open("/studio/plan/plan-a?volet=reglages");
    const shared = [...w.element.classList].filter((c) =>
      w.get("[data-testid=plan-grid]").classes().includes(c),
    );
    expect(shared).toEqual([]);
  });

  test("le plan, ses dates et ce qu'il y a en plus chaque jour", async () => {
    const w = await open();
    expect(w.get("h1").text()).toBe("Plan A");
    expect(w.text()).toContain("4 semaines");
    expect(w.text()).toContain("Du 30 nov. au 27 déc.");
    expect(w.text()).toContain("En plus, chaque jour : Chaque jour");
    expect(w.text()).toContain("Les parties du corps");
    expect(useProgrammeDrafts().live).toBe(true);
    w.unmount();
    view = null;
    expect(useProgrammeDrafts().live).toBe(false);
  });

  test("« Enregistré » au bout des dates ; la séance de chaque jour s'ouvre", async () => {
    const w = await open();
    const status = w.get("[data-testid=plan-status]");
    expect(status.text()).toBe("Enregistré");
    expect(status.element.parentElement!.textContent).toContain("Du 30 nov. au 27 déc.");
    const link = w.findAll("a").find((a) => a.text() === "Chaque jour");
    expect(link!.attributes("href")).toBe("/studio/seances/chaque-jour");
    expect(w.get("[data-goal] svg").attributes("aria-hidden")).toBe("true");
  });

  test("la silhouette : plus il y a de jours, plus la teinte est pleine", async () => {
    const w = await open();
    const parts = w.findAll("[data-testid=body-map] .part.principal");
    expect(parts.length).toBeGreaterThan(0);
    expect(parts[0]!.attributes("style")).toContain("fill-opacity: 0.35");
  });

  test("un objectif choisi s'enfonce ; sans séance, il le dit", async () => {
    const w = await open();
    const [first, second] = w.findAll("[data-goal]");
    expect(first!.text()).toBe("Tenir la planche");
    expect(second!.text()).toContain("· aucune séance");
    expect(first!.attributes("aria-pressed")).toBe("false");
    await first!.trigger("click");
    expect(first!.attributes("aria-pressed")).toBe("true");
    expect(w.get('[data-cell="jeu-1"]').attributes("data-off")).toBeDefined();
    await first!.trigger("click");
    expect(w.find("[data-off]").exists()).toBe(false);
  });

  test("toucher une case ouvre le volet dans l'adresse ; Retour le ferme", async () => {
    const w = await open();
    await w.get('[data-cell="mar-1"]').trigger("click");
    await flushPromises();
    expect(query()).toEqual({ volet: "jour", semaine: "1", jour: "mardi" });
    expect(w.get("[data-testid=plan-pane] h2").text()).toBe("Mardi, semaine 1");
    await w.get('[data-cell="jeu-1"]').trigger("click");
    await flushPromises();
    expect(query().jour).toBe("jeudi");
    router.back();
    await flushPromises();
    expect(w.find("[data-testid=plan-pane]").exists()).toBe(false);
  });

  test("Échap ferme la bulle, puis le volet, et rend le clavier à la case", async () => {
    const w = await open();
    const cell = w.get<HTMLButtonElement>('[data-cell="mar-1"]');
    cell.element.focus();
    await cell.trigger("click");
    await flushPromises();
    await w.get("[data-testid=info]").trigger("click");
    expect(w.find("[data-testid=info-text]").exists()).toBe(true);
    await escape();
    expect(w.find("[data-testid=info-text]").exists()).toBe(false);
    expect(w.find("[data-testid=plan-pane]").exists()).toBe(true);
    await escape();
    expect(w.find("[data-testid=plan-pane]").exists()).toBe(false);
    expect(document.activeElement).toBe(cell.element);
  });

  test("une adresse fausse n'ouvre rien", async () => {
    const w = await open("/studio/plan/plan-a?volet=jour&semaine=9&jour=mardi");
    expect(w.find("[data-testid=plan-pane]").exists()).toBe(false);
    expect(w.find('[data-cell="mar-1"]').exists()).toBe(true);
  });

  test("les réglages et les points à regarder s'ouvrent depuis l'en-tête", async () => {
    const w = await open();
    await button(w, "Régler le plan").trigger("click");
    await flushPromises();
    expect(query()).toEqual({ volet: "reglages" });
    expect(w.get("[data-testid=plan-pane] h2").text()).toBe("Régler le plan");
  });
});

describe("états", () => {
  test("chargement", async () => {
    useStudioStore().state = null;
    expect((await open()).text()).toContain("Chargement…");
  });

  test("pas de plan à cette adresse", async () => {
    const w = await open("/studio/plan/absent");
    expect(w.get("[role=alert]").text()).toContain("Ce plan n'existe pas.");
  });

  test("note illisible", async () => {
    const state = planState({ invalid: [{ path: PLAN_PATH, text: "x", errors: ["start"] }] });
    state.studio.programmes = [];
    useStudioStore().apply(state);
    expect((await open()).find("[data-testid=invalid-note]").exists()).toBe(true);
  });

  test("enregistrement raté : la raison et « Réessayer »", async () => {
    const w = await open();
    api.saveNote.mockResolvedValueOnce({ ok: false, status: 500, error: "Disque plein" });
    const drafts = useProgrammeDrafts();
    drafts.edit((d) => ({ ...d, name: "Plan B" }));
    await drafts.flush("plan-a");
    await flushPromises();
    const status = w.get("[data-testid=plan-status]");
    expect(status.text()).toContain("Pas enregistré");
    expect(status.text()).toContain("Disque plein");
    api.saveNote.mockResolvedValueOnce({ ok: true, data: planState({}, { name: "Plan B" }) });
    await button(w, "Réessayer").trigger("click");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledTimes(2);
    expect(w.get("[data-testid=plan-status]").text()).not.toContain("Pas enregistré");
  });

  test("conflit : recharger ou garder sa version", async () => {
    const w = await open();
    const drafts = useProgrammeDrafts();
    drafts.edit((d) => ({ ...d, name: "Plan B" }));
    api.saveNote.mockResolvedValueOnce({ ok: false, status: 409, error: "Conflit" });
    await drafts.flush("plan-a");
    await flushPromises();
    expect(w.get("[data-testid=plan-status]").text()).toContain("Cette note a changé ailleurs");
    expect(button(w, "Garder ma version").exists()).toBe(true);
    api.getState.mockResolvedValue({ ok: true, data: planState() });
    await button(w, "Recharger").trigger("click");
    await flushPromises();
    expect(w.get("h1").text()).toBe("Plan A");
  });
});
