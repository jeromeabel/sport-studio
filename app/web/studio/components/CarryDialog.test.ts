// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { readState } from "../../../node/studio-state";
import { programmePath, studioClock } from "../programme";
import { useStudioStore } from "../store";
import CarryDialog from "./CarryDialog.vue";

vi.mock("../api", () => ({ carryPlan: vi.fn(), carry: vi.fn() }));
const api = await import("../api");

const state = await readState("app/demo/studio");
const PATH = programmePath("demo");

// La démo (début 2026-11-30, 4 semaines) est terminée à partir du 2026-12-28.
let clock: ReturnType<typeof vi.spyOn>;
afterEach(() => clock.mockRestore());

beforeEach(() => {
  clock = vi.spyOn(studioClock, "today").mockReturnValue("2027-01-04");
  setActivePinia(createPinia());
  vi.mocked(api.carryPlan).mockReset();
  vi.mocked(api.carryPlan).mockResolvedValue({
    ok: true,
    data: { allowed: false, reason: "programme en cours jusqu'au 27/12" },
  });
});

describe("CarryDialog", () => {
  test("plan chargé à l'ouverture seulement : un GET par ouverture, aucun au changement d'état", async () => {
    const store = useStudioStore();
    store.state = structuredClone(state);
    const w = mount(CarryDialog, { props: { slug: "demo" } });
    await flushPromises();
    expect(api.carryPlan).not.toHaveBeenCalled();

    store.apply(structuredClone(state));
    await flushPromises();
    expect(api.carryPlan).not.toHaveBeenCalled();

    await w.find("[data-action=carry]").trigger("click");
    await flushPromises();
    expect(api.carryPlan).toHaveBeenCalledTimes(1);
    expect(api.carryPlan).toHaveBeenCalledWith("demo");
    expect(w.find("[data-testid=carry-reason]").text()).toContain("programme en cours");
    expect(w.find("[data-testid=carry-preview]").exists()).toBe(false);

    store.apply(structuredClone(state));
    await flushPromises();
    expect(api.carryPlan).toHaveBeenCalledTimes(1);

    await w.find("[data-action=carry]").trigger("click"); // fermer
    await w.find("[data-action=carry]").trigger("click"); // rouvrir
    await flushPromises();
    expect(api.carryPlan).toHaveBeenCalledTimes(2);
  });

  test("programme pas terminé : bouton grisé d'emblée avec la raison, aucun GET", async () => {
    clock.mockReturnValue("2026-12-01");
    useStudioStore().state = structuredClone(state);
    const w = mount(CarryDialog, { props: { slug: "demo" } });
    await flushPromises();
    expect(w.find("[data-action=carry]").attributes("disabled")).toBeDefined();
    expect(w.find("[data-testid=carry-reason]").text()).toContain(
      "programme en cours jusqu'au 27/12",
    );
    await w.find("[data-action=carry]").trigger("click");
    await flushPromises();
    expect(api.carryPlan).not.toHaveBeenCalled();
  });

  test("note du programme changée : aperçu refermé, sans nouveau GET", async () => {
    vi.mocked(api.carryPlan).mockResolvedValue({
      ok: true,
      data: {
        allowed: true,
        updates: [{ seance: "renfo-demo", step: "planche", after: { sets: 2, hold: 40 } }],
        affected: [],
      },
    });
    const store = useStudioStore();
    store.state = structuredClone(state);
    const w = mount(CarryDialog, { props: { slug: "demo" } });
    await w.find("[data-action=carry]").trigger("click");
    await flushPromises();
    expect(w.find("[data-testid=carry-preview]").exists()).toBe(true);

    const same = structuredClone(state); // autre état, même version du programme
    store.apply(same);
    await flushPromises();
    expect(w.find("[data-testid=carry-preview]").exists()).toBe(true);

    const next = structuredClone(state);
    next.versions[PATH] = "autre";
    store.apply(next);
    await flushPromises();
    expect(w.find("[data-testid=carry-preview]").exists()).toBe(false);
    expect(api.carryPlan).toHaveBeenCalledTimes(1);
  });
});
