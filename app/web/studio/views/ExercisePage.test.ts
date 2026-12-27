// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import type { StudioState } from "../api";
import { useExerciseDrafts } from "../exercise-drafts";
import { planState } from "../plan-fixture";
import { studioClock } from "../programme";
import { LIVE_SAVE_MS, useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import ExercisePage from "./ExercisePage.vue";

const api = vi.hoisted(() => ({ getState: vi.fn(), saveNote: vi.fn(), getProfilNote: vi.fn() }));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

let view: VueWrapper | null = null;
const today = studioClock.today;
const stub = { template: "<i/>" };
const PATH = "catalogue/pompe-essai.md";
function state(more: object = {}, version = "v1", over: object = {}): StudioState {
  const s = planState(over);
  s.versions = { ...s.versions, [PATH]: version };
  s.studio.exercises = [
    {
      slug: "pompe-essai",
      name: "Pompes",
      type: "renfo",
      zones: ["bras", "tronc"],
      equipment: [],
      muscles: { principal: ["poitrine"], aide: [] },
      postures: [
        { image: "haut.png", label: "Haut" },
        { image: "bas.png", label: "Bas" },
      ],
      cues: ["Dos : plat, immobile", "Lentement"],
      notes:
        "- Plus facile : mains au mur ; ou genoux au sol\n- Plus dur : a ; ou b ; ou c ; ou d\n",
      private: false,
      ...more,
    },
  ] as never;
  return s;
}
async function open(slug = "pompe-essai") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/exercices", name: "studio-exercises", component: stub },
      { path: "/studio/exercices/:slug", name: "studio-exercise", component: stub },
      {
        path: "/studio/exercices/:slug/reglages",
        name: "studio-exercise-settings",
        component: stub,
      },
      { path: "/studio/seances/:slug", name: "studio-seance", component: stub },
      { path: "/:all(.*)*", component: stub },
    ],
  });
  await router.push(`/studio/exercices/${slug}`);
  view = mount(ExercisePage, {
    props: { slug },
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
  return view;
}
async function type(w: VueWrapper, id: string, text: string) {
  const el = w.get(`[data-edit="${id}"]`);
  await el.trigger("focus");
  el.element.textContent = text;
  await el.trigger("input");
}
const wait = async (ms = LIVE_SAVE_MS) => {
  await vi.advanceTimersByTimeAsync(ms);
  await flushPromises();
};
const status = (w: VueWrapper) => w.get("[data-testid=exercise-status]").text();

beforeEach(() => {
  vi.useFakeTimers();
  setActivePinia(createPinia());
  studioClock.today = () => "2026-12-01";
  api.getProfilNote.mockResolvedValue({ ok: false, status: 404, error: "absente" });
  api.saveNote.mockReset();
  api.saveNote.mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  studioClock.today = today;
  view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("ExercisePage, lecture", () => {
  test("images, consignes, façons et séances du plan", async () => {
    useStudioStore().apply(state());
    const w = await open();
    expect(w.get("h1").text()).toBe("Pompes");
    expect(w.text()).toContain("Force · bras, tronc");
    expect(w.findAll("img")).toHaveLength(2);
    expect(w.findAll("dt").map((x) => x.text())).toEqual(["Dos", ""]);
    expect(w.findAll("dd").map((x) => x.text())).toEqual(["Plat, immobile", "Lentement"]);
    expect(w.text()).toContain("Genoux au sol");
    expect(w.get("[data-testid=exercise-seances] a").attributes("href")).toBe(
      "/studio/seances/renfo-a",
    );
    expect(w.text()).not.toContain("Voir avec le soignant");
  });

  test("un objectif de sa séance n'est pas prêté à l'exercice", async () => {
    useStudioStore().apply(state());
    const w = await open();
    expect(w.find("[data-testid=exercise-seances]").exists()).toBe(true);
    expect(w.findAll("h2").map((h) => h.text())).not.toContain("Objectifs");
  });

  test("trois façons d'abord, puis toutes", async () => {
    useStudioStore().apply(state());
    const w = await open();
    expect(w.findAll("[data-testid=harder] li")).toHaveLength(3);
    await w.get("[data-testid=all-ways]").trigger("click");
    expect(w.findAll("[data-testid=harder] li")).toHaveLength(4);
  });

  test("au-delà de deux images : « D'autres façons », avec leur nom", async () => {
    const postures = ["un", "deux", "trois"].map((l) => ({ image: `${l}.png`, label: l }));
    useStudioStore().apply(state({ postures }));
    const w = await open();
    expect(w.get("[data-testid=other-ways]").text()).toContain("trois");
    expect(w.find("[data-testid=easier]").exists()).toBe(false);
  });

  test("en attente d'un avis : la phrase du soignant", async () => {
    const regles = { items: [{ genre: "attente", cible: "pompe-essai" }], errors: [] };
    useStudioStore().apply(state({}, "v1", { regles }));
    expect((await open()).text()).toContain("Voir avec le soignant");
  });

  test("exercice inconnu : dit, avec un lien", async () => {
    useStudioStore().apply(state());
    const w = await open("rien");
    expect(w.get("[role=alert]").text()).toContain("Cet exercice n'existe pas.");
  });
});

describe("ExercisePage, correction", () => {
  test("un texte corrigé s'écrit seul et garde le reste de la note", async () => {
    useStudioStore().apply(state());
    const w = await open();
    await type(w, "0", "Droit");
    expect(status(w)).toBe("Enregistrement…");
    expect(api.saveNote).not.toHaveBeenCalled();
    api.saveNote.mockResolvedValue({
      ok: true,
      data: state({ cues: ["Dos : droit", "Lentement"] }, "v2"),
    });
    await wait();
    const sent = api.saveNote.mock.calls[0]![0];
    expect(sent).toMatchObject({ kind: "exercise", slug: "pompe-essai", base: "v1" });
    // La casse de la note est gardée : la majuscule n'est que de l'affichage.
    expect(sent.cues).toEqual(["Dos : droit", "Lentement"]);
    expect(sent.data.muscles).toEqual({ principal: ["poitrine"], aide: [] });
    expect(sent.data).not.toHaveProperty("slug");
    expect(sent.data).not.toHaveProperty("notes");
    expect(sent.notes).toContain("Plus facile");
    expect(status(w)).toBe("Enregistré");
  });

  test("« Annuler » rend le texte d'avant la correction", async () => {
    useStudioStore().apply(state());
    const w = await open();
    await type(w, "name", "Pompe");
    await type(w, "name", "Pompes lentes");
    expect(useSeanceDrafts().toast?.text).toBe("Nom corrigé.");
    useSeanceDrafts().undoToast();
    await flushPromises();
    expect(w.get("h1").text()).toBe("Pompes");
    await wait();
    expect(api.saveNote).not.toHaveBeenCalled();
  });

  test("« Annuler » après l'écriture réécrit l'ancien texte", async () => {
    useStudioStore().apply(state());
    const w = await open();
    await type(w, "name", "Pompes lentes");
    api.saveNote.mockResolvedValue({ ok: true, data: state({ name: "Pompes lentes" }, "v2") });
    await wait();
    useSeanceDrafts().undoToast();
    await wait();
    expect(api.saveNote.mock.calls[1]![0]).toMatchObject({ base: "v2", data: { name: "Pompes" } });
  });

  test("annuler et refaire après l'écriture, sans le message ; note changée ailleurs : plus rien", async () => {
    useStudioStore().apply(state());
    const w = await open();
    const notes = useExerciseDrafts();
    await type(w, "name", "Pompes lentes");
    api.saveNote.mockResolvedValueOnce({ ok: true, data: state({ name: "Pompes lentes" }, "v2") });
    await wait();
    useSeanceDrafts().toast = null;
    expect(notes.canUndo("pompe-essai")).toBe(true);
    api.saveNote.mockResolvedValueOnce({ ok: true, data: state({}, "v3") });
    notes.undo("pompe-essai");
    await wait();
    expect(w.get("h1").text()).toBe("Pompes");
    expect(notes.canUndo("pompe-essai")).toBe(false);
    notes.redo("pompe-essai");
    expect(notes.text("pompe-essai")!.name).toBe("Pompes lentes");
    api.saveNote.mockResolvedValueOnce({ ok: true, data: state({ name: "Pompes lentes" }, "v4") });
    await wait();
    useStudioStore().apply(state({ name: "Ailleurs" }, "v5"));
    expect(notes.canUndo("pompe-essai")).toBe(false);
    expect(notes.undo("pompe-essai")).toBe(false);
  });

  test("un texte vidé n'est pas écrit et revient en quittant le champ", async () => {
    useStudioStore().apply(state());
    const w = await open();
    await type(w, "0", "  ");
    await wait();
    expect(api.saveNote).not.toHaveBeenCalled();
    await w.get('[data-edit="0"]').trigger("blur");
    expect(w.get('[data-edit="0"]').text()).toBe("Plat, immobile");
  });

  test("refusé : la raison reste, « Réessayer » renvoie", async () => {
    useStudioStore().apply(state());
    const w = await open();
    api.saveNote.mockResolvedValue({ ok: false, status: 422, error: "nom refusé" });
    await type(w, "name", "X");
    await wait();
    expect(status(w)).toContain("Pas enregistré : nom refusé");
    api.saveNote.mockResolvedValue({ ok: true, data: state({ name: "X" }, "v2") });
    await w.get("[data-testid=exercise-status] button").trigger("click");
    await flushPromises();
    expect(status(w)).toBe("Enregistré");
  });

  test("note changée ailleurs : « Garder ma version » ne remplace que les textes touchés", async () => {
    useStudioStore().apply(state());
    const w = await open();
    api.saveNote.mockResolvedValue({ ok: false, status: 409, error: "changée" });
    api.getState.mockResolvedValue({ ok: true, data: state({ zones: ["dos"] }, "v9") });
    await type(w, "name", "Pompes lentes");
    await wait();
    expect(status(w)).toContain("Cette note a changé ailleurs.");
    api.saveNote.mockResolvedValue({ ok: true, data: state({ name: "Pompes lentes" }, "v10") });
    await w.findAll("[data-testid=exercise-status] button")[1]!.trigger("click");
    await flushPromises();
    expect(api.saveNote.mock.calls[1]![0]).toMatchObject({
      base: "v9",
      data: { name: "Pompes lentes", zones: ["dos"] },
    });
  });

  test("frappe pendant l'écriture : la suite part avec la nouvelle version", async () => {
    useStudioStore().apply(state());
    const w = await open();
    let done: (r: unknown) => void = () => {};
    api.saveNote.mockReturnValueOnce(new Promise((r) => (done = r)));
    await type(w, "name", "Pompes l");
    await wait();
    await type(w, "name", "Pompes lentes");
    done({ ok: true, data: state({ name: "Pompes l" }, "v2") });
    await wait();
    expect(api.saveNote).toHaveBeenCalledTimes(2);
    expect(api.saveNote.mock.calls[1]![0]).toMatchObject({
      base: "v2",
      data: { name: "Pompes lentes" },
    });
    expect(useExerciseDrafts().allDirty).toEqual(["pompe-essai"]);
  });
});
