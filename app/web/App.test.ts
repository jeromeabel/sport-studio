// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { createMemoryHistory } from "vue-router";
import App from "./App.vue";
import { makeRouter } from "./router";

async function mountAt(path: string) {
  const router = makeRouter(createMemoryHistory());
  router.push(path);
  await router.isReady();
  return mount(App, { global: { plugins: [router, createPinia()] } });
}

describe("App", () => {
  test("l'accueil s'affiche sur /", async () => {
    const w = await mountAt("/");
    expect(w.text()).toContain("Sport Studio");
  });

  test("l'onglet courant porte aria-current=page", async () => {
    const w = await mountAt("/journal");
    const current = w.findAll("nav a[aria-current=page]");
    expect(current).toHaveLength(1);
    expect(current[0]?.text()).toBe("Journal");
  });

  test("le lecteur est immersif : ni en-tête ni navigation basse", async () => {
    const w = await mountAt("/seance/x/go");
    expect(w.find("nav").exists()).toBe(false);
    expect(w.find("header").exists()).toBe(false);
  });
});
