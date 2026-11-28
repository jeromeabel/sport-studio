// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { readState } from "../../../node/studio-state";
import { useStudioStore } from "../store";
import CarryDialog from "./CarryDialog.vue";

vi.mock("../api", () => ({ carryPlan: vi.fn(), carry: vi.fn() }));
const api = await import("../api");

const state = await readState("app/demo/studio");

beforeEach(() => {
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
});
