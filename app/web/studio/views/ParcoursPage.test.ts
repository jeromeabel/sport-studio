// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { ParcoursList } from "../../../domain/parcours";
import { useStudioStore } from "../store";
import ParcoursPage from "./ParcoursPage.vue";

const api = vi.hoisted(() => ({ saveNote: vi.fn() }));
vi.mock("../api", async (original) => ({ ...(await original<object>()), ...api }));

const PATH = "data/parcours/footing.md";
const state = (parcours: ParcoursList, version = "v1") =>
  ({ studio: { parcours }, versions: { [PATH]: version }, invalid: [], root: "/r" }) as never;
const list = (): ParcoursList => ({
  defaut: "lac",
  parcours: [
    { id: "lac", nom: "Lac", km: 5, passages: ["Gare", "Lac"] },
    { id: "pont", nom: "Pont", km: 8.5, passages: ["Gare", "Pont"] },
  ],
});

let w: VueWrapper;
const at = (id: string) => w.find(`[data-testid="${id}"]`);
const saved = () => api.saveNote.mock.lastCall?.[0].data as ParcoursList;
const wait = async () => {
  await vi.advanceTimersByTimeAsync(600);
  await flushPromises();
};

beforeEach(async () => {
  vi.useFakeTimers();
  const pinia = createPinia();
  setActivePinia(pinia);
  useStudioStore().state = state(list());
  api.saveNote.mockReset();
  api.saveNote.mockImplementation(({ data }) =>
    Promise.resolve({ ok: true, data: state(data, "v2") }),
  );
  w = mount(ParcoursPage, { global: { plugins: [pinia] }, attachTo: document.body });
  await flushPromises();
});
afterEach(() => {
  w.unmount();
  vi.useRealTimers();
});

describe("ParcoursPage", () => {
  test("se lit d'abord : aucun volet ouvert, rien d'écrit", () => {
    expect(w.findAll('[data-testid="route-row"]')).toHaveLength(2);
    expect(at("route-pane").exists()).toBe(false);
    expect(api.saveNote).not.toHaveBeenCalled();
  });

  test("une distance corrigée s'écrit seule ; une distance illisible est refusée", async () => {
    await at("route-row").trigger("click");
    await at("route-km").setValue("abc");
    expect(w.find('[role="alert"] [data-kind="error"]').exists()).toBe(true);
    await wait();
    expect(api.saveNote).not.toHaveBeenCalled();
    await at("route-km").setValue("5,2");
    await wait();
    expect(saved().parcours[0]?.km).toBe(5.2);
    expect(api.saveNote.mock.lastCall?.[0].base).toBe("v1");
  });

  test("un ajout entre dans la liste avec un nom et une distance", async () => {
    await at("route-add").trigger("click");
    await at("route-name").setValue("Phare");
    await wait();
    expect(api.saveNote).not.toHaveBeenCalled();
    await at("route-km").setValue("3");
    await wait();
    expect(saved().parcours.map((p) => p.nom)).toEqual(["Lac", "Pont", "Phare"]);
  });

  test("supprimer le parcours par défaut retire aussi le défaut", async () => {
    await at("route-row").trigger("click");
    await at("route-remove").trigger("click");
    await wait();
    expect(saved()).toEqual({ parcours: [list().parcours[1]] });
  });

  test("note changée ailleurs : dit, rien n'est écrasé", async () => {
    api.saveNote.mockResolvedValue({ ok: false, status: 409, error: "changée" });
    await at("route-row").trigger("click");
    await at("route-name").setValue("Étang");
    await wait();
    expect(at("parcours-status").text()).toContain("La note a changé ailleurs");
  });
});
