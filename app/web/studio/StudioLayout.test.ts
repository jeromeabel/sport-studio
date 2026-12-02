// @vitest-environment jsdom
import { describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import StudioLayout from "./StudioLayout.vue";

vi.mock("./api", () => ({
  getState: vi.fn(async () => ({ ok: false, status: 0, error: "hors ligne" })),
}));

describe("StudioLayout", () => {
  test("la vue est remontée quand seule la query change (?suite=)", async () => {
    setActivePinia(createPinia());
    const mounted = vi.fn();
    const Page = { template: "<div />", mounted };
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/studio/p", component: Page }],
    });
    await router.push("/studio/p?suite=a");
    await router.isReady();
    mount(StudioLayout, { global: { plugins: [router] } });
    await flushPromises();
    expect(mounted).toHaveBeenCalledTimes(1);
    await router.push("/studio/p?suite=b");
    await flushPromises();
    expect(mounted).toHaveBeenCalledTimes(2);
  });

  test("la navigation suit Exercices → Séances → Programmes", async () => {
    setActivePinia(createPinia());
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/:p(.*)*", component: { template: "<div />" } }],
    });
    await router.push("/studio");
    await router.isReady();
    const w = mount(StudioLayout, { global: { plugins: [router] } });
    await flushPromises();
    const labels = w.findAll("nav a").map((a) => a.text());
    expect(labels).toEqual([
      "Accueil",
      "Exercices",
      "Séances",
      "Programmes",
      "Conseils",
      "Propositions",
    ]);
    expect(w.find('nav a[href="/studio/exercices"]').exists()).toBe(true);
  });
});
