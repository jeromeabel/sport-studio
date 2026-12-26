// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { planState } from "../plan-fixture";
import { studioClock } from "../programme";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import SeancePage from "./SeancePage.vue";

const api = vi.hoisted(() => ({
  getState: vi.fn(),
  saveSeance: vi.fn(),
  saveSeanceDraft: vi.fn(),
  getProfilNote: vi.fn(),
}));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

const exercise = (slug: string, name: string, type = "renfo") => ({
  slug,
  name,
  type,
  zones: ["poitrine", "bras"],
  equipment: [],
  muscles: { principal: ["poitrine"], aide: [] },
  postures: [{ image: `${slug}.png` }],
  cues: [],
  notes: "",
  private: false,
});
/** Deux étapes dans « Corps » et une séance hors du plan, en plus du plan d'essai. */
function state(over: object = {}, step: object = {}) {
  const s = planState(over);
  const [renfo, daily] = s.studio.seances as unknown as [
    { phases: { title: string; steps: object[] }[] },
    object,
  ];
  const phases = [
    { title: "Échauffement", steps: [{ id: "e1", label: "Marche sur place" }] },
    {
      title: "Corps",
      steps: [
        { ...renfo.phases[0]!.steps[0]!, detail: "2 × 8, dos plat ; souffle en montant", ...step },
        { id: "p2", slug: "gainage-essai", label: "Gainage", dose: { sets: 2, hold: 30 } },
      ],
    },
  ];
  const full = { ...renfo, phases, plan: { but: "Tenir plus longtemps" } };
  return {
    ...s,
    materiel: { value: null, error: null },
    versions: {
      ...s.versions,
      "data/seances/renfo-a.md": "s1",
      "data/seances/libre.md": "l1",
      "data/seances/chaque-jour.md": "c1",
    },
    studio: {
      ...s.studio,
      exercises: [
        exercise("pompe-essai", "Pompe essai"),
        exercise("gainage-essai", "Gainage essai"),
        exercise("pompe-mur", "Pompe au mur"),
      ],
      seances: [full, daily, { ...full, slug: "libre", title: "Séance libre" }],
    },
  } as unknown as ReturnType<typeof planState>;
}

let view: VueWrapper | null = null;
let router: Router;
const today = studioClock.today;
async function open(path = "/studio/seances/renfo-a") {
  const stub = { template: "<i/>" };
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/seances", name: "studio-seances", component: stub },
      { path: "/studio/seances/:slug", name: "studio-seance", component: stub },
      { path: "/studio/seances/:slug/reglages", name: "studio-seance-settings", component: stub },
      {
        path: "/studio/seances/:slug/exercice/:exo",
        name: "studio-seance-exercise",
        component: stub,
      },
      { path: "/studio/plan/:slug", name: "studio-plan", component: stub },
      { path: "/:all(.*)*", component: stub },
    ],
  });
  await router.push(path);
  view = mount(SeancePage, {
    props: { slug: String(router.currentRoute.value.params.slug) },
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
  return view;
}
const query = () => router.currentRoute.value.query;
const pane = (w: VueWrapper) => w.find("[data-testid=seance-pane]");
const button = (w: VueWrapper, text: string) =>
  w.findAll("button").find((b) => b.text().startsWith(text))!;
const names = (w: VueWrapper) => w.findAll("[data-testid=step-name]").map((x) => x.text());
const press = async (b: { trigger: (e: string) => Promise<void> }) => {
  await b.trigger("click");
  await flushPromises();
};
const form = (slug = "renfo-a") => useSeanceDrafts().get(slug)!.draft.form;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  // L'écriture part à la fermeture : sans réponse, rien ne revient après le test.
  api.saveSeance.mockReturnValue(new Promise(() => {}));
  studioClock.today = () => "2026-12-01";
  api.getProfilNote.mockResolvedValue({
    ok: true,
    data: {
      name: "objectifs",
      version: "o1",
      body: "",
      data: { objectifs: [{ id: "tenir", texte: "Tenir la planche", rang: "prioritaire" }] },
    },
  });
  useStudioStore().apply(state());
});
afterEach(() => {
  studioClock.today = today;
  view?.unmount();
  view = null;
});

describe("SeancePage, lecture", () => {
  test("nom, but, objectifs et une liste d'exercices avec la dose de la semaine", async () => {
    const w = await open();
    expect(w.get("h1").text()).toBe("Renfo A");
    expect(w.text()).toContain("Tenir plus longtemps.");
    expect(w.get("[data-testid=seance-goals]").text()).toContain("Tenir la planche");
    expect(w.text()).toContain("Chiffres de la semaine 1");
    expect(names(w)).toEqual(["Marche sur place", "Pompes", "Gainage"]);
    expect(w.findAll("[data-testid=step-dose]").map((x) => x.text())).toEqual([
      "Libre",
      "2 × 8",
      "2 × 30 s",
    ]);
    expect(pane(w).exists()).toBe(false);
  });
  test("chaque vignette est sur papier, avec une icône quand l'image manque", async () => {
    const w = await open();
    const images = w.findAll("[data-testid=step-image]");
    expect(images.map((i) => i.classes("plate"))).toEqual([true, true, true]);
    expect(images.map((i) => i.find("svg").exists())).toEqual([true, false, false]);
    expect(images.map((i) => i.find("img").exists())).toEqual([false, true, true]);
  });
  test("la dose est sous le nom : le volet ne la cache pas", async () => {
    const w = await open();
    const name = w.findAll("[data-testid=step-name]")[1]!.element;
    expect(name.nextElementSibling?.getAttribute("data-testid")).toBe("step-dose");
    // Un même bloc, pas deux colonnes de la rangée.
    expect(name.parentElement?.matches("[data-testid=step-row]")).toBe(false);
  });
  test("hors du plan : ni semaine ni objectif", async () => {
    const w = await open("/studio/seances/libre");
    expect(w.text()).not.toContain("Chiffres de la semaine");
    expect(w.find("[data-testid=seance-goals]").exists()).toBe(false);
  });
  test("une séance disparue le dit et ramène à la liste", async () => {
    const w = await open("/studio/seances/partie");
    expect(w.text()).toContain("Cette séance n'existe plus.");
    expect(w.get("[role=alert] a").attributes("href")).toBe("/studio/seances");
  });
});

describe("SeancePage, volet d'un exercice", () => {
  test("toucher une rangée montre ses consignes et ses semaines", async () => {
    const w = await open();
    await press(w.findAll("[data-testid=step-row]")[1]!);
    expect(query()).toEqual({ etape: "p1" });
    const p = pane(w);
    expect(p.text()).toContain("Dos plat");
    expect(p.text()).toContain("Souffle en montant");
    expect(p.text()).toContain("Semaines 1 à 3");
    expect(p.text()).toContain("3 × 8");
    expect(p.get("[data-testid=change-in-plan]").attributes("href")).toBe(
      "/studio/plan/plan-a?volet=jour&semaine=1&jour=mardi",
    );
    expect(p.find("[aria-label^=Plus]").exists()).toBe(false);
  });
  test("hors du plan, la dose se règle sur place", async () => {
    const w = await open("/studio/seances/libre?etape=p1");
    expect(pane(w).find("[data-testid=change-in-plan]").exists()).toBe(false);
    await press(pane(w).get('[aria-label="Plus, fois"]'));
    expect(form("libre").phases[1]!.steps[0]!.dose).toEqual({ sets: 2, reps: 9 });
  });
  test("remplacer garde la place et passe au nouvel exercice", async () => {
    const w = await open("/studio/seances/renfo-a?etape=p1");
    await press(
      pane(w)
        .findAll("[data-testid=exercise-option]")
        .find((b) => b.text().includes("Pompe au mur"))!,
    );
    expect(names(w)).toEqual(["Marche sur place", "Pompe au mur", "Gainage"]);
    expect(query().etape).toBe(form().phases[1]!.steps[0]!.id);
    expect(useSeanceDrafts().toast?.undo).toBe(true);
  });
  test("plus haut et plus bas s'arrêtent au bord de la phase", async () => {
    const w = await open("/studio/seances/renfo-a?etape=p1");
    expect(button(w, "Plus haut").attributes("disabled")).toBeDefined();
    await press(button(w, "Plus bas"));
    expect(names(w)).toEqual(["Marche sur place", "Gainage", "Pompes"]);
    expect(button(w, "Plus bas").attributes("disabled")).toBeDefined();
  });
  test("les gestes sont juste après « Combien », avant « Remplacer par »", async () => {
    const w = await open("/studio/seances/renfo-a?etape=p1");
    const text = pane(w).text();
    const order = ["Combien", "Plus haut", "Retirer", "Remplacer par"].map((t) => text.indexOf(t));
    expect(order.every((n) => n >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });
  test("retirer ferme le volet et se défait", async () => {
    const w = await open("/studio/seances/renfo-a?etape=p1");
    await press(button(w, "Retirer"));
    expect(names(w)).toEqual(["Marche sur place", "Gainage"]);
    expect(pane(w).exists()).toBe(false);
    useSeanceDrafts().undoToast();
    await flushPromises();
    expect(names(w)).toEqual(["Marche sur place", "Pompes", "Gainage"]);
  });
  test("à surveiller : ni dose ni remplacement, « Voir avec le soignant »", async () => {
    useStudioStore().apply(state({}, { status: "caution" }));
    const w = await open("/studio/seances/renfo-a?etape=p1");
    expect(pane(w).text()).toContain("Voir avec le soignant");
    expect(pane(w).find("[data-testid=exercise-option]").exists()).toBe(false);
    expect(pane(w).text()).not.toContain("Combien");
  });
  test("Échap ferme ; une étape inconnue n'ouvre rien", async () => {
    const w = await open("/studio/seances/renfo-a?etape=p1");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    await flushPromises();
    expect(query()).toEqual({});
    await router.push("/studio/seances/renfo-a?etape=zzz");
    await flushPromises();
    expect(pane(w).exists()).toBe(false);
  });
});

describe("SeancePage, ajout", () => {
  test("« Ajouter un exercice » vise le corps et ajoute à la fin de la phase choisie", async () => {
    const w = await open();
    await press(w.get("[data-testid=add-exercise]"));
    expect(pane(w).get("[aria-pressed=true]").text()).toBe("Corps");
    await pane(w).get("input").setValue("mur");
    const found = pane(w).findAll("[data-testid=exercise-option]");
    expect(found.map((b) => b.text())).toEqual([expect.stringContaining("Pompe au mur")]);
    await press(found[0]!);
    expect(names(w)).toEqual(["Marche sur place", "Pompes", "Gainage", "Pompe au mur"]);
  });
  test("une recherche sans résultat le dit", async () => {
    const w = await open("/studio/seances/renfo-a?ajout=0");
    expect(pane(w).get("[aria-pressed=true]").text()).toBe("Échauffement");
    await pane(w).get("input").setValue("zzz");
    expect(pane(w).text()).toContain("Aucun exercice à ce nom.");
  });
  test("un bilan n'a pas de bouton d'ajout", async () => {
    useStudioStore().apply(state({}, { slug: undefined, repere: "gainage" }));
    const w = await open();
    expect(w.find("[data-testid=add-exercise]").exists()).toBe(false);
    expect(w.text()).toMatch(/Tests · /);
    expect(w.text()).not.toMatch(/(Force|Souplesse|Souffle) · /);
  });
});

describe("SeancePage, enregistrement", () => {
  test("une note changée ailleurs propose les deux versions", async () => {
    const w = await open("/studio/seances/libre?etape=p1");
    api.saveSeance.mockResolvedValue({
      ok: false,
      status: 409,
      error: "changée",
      data: state(),
    });
    await press(pane(w).get('[aria-label="Plus, fois"]'));
    expect(w.get("[data-testid=seance-status]").text()).toBe("Enregistrement…");
    await useSeanceDrafts().flush("libre");
    await flushPromises();
    const said = w.get("[data-testid=seance-status]").text();
    expect(said).toContain("Cette note a changé ailleurs.");
    expect(said).toContain("Recharger");
    expect(said).toContain("Garder ma version");
  });
});
