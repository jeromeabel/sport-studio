// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { describe, expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { createMemoryHistory } from "vue-router";
import App from "./App.vue";
import { makeDb } from "./db";
import { makeRouter } from "./router";
import { appDeps } from "./stores/app";

async function mountAt(path: string) {
  appDeps.db = makeDb(crypto.randomUUID());
  const router = makeRouter(createMemoryHistory());
  router.push(path);
  await router.isReady();
  const w = mount(App, { global: { plugins: [router, createPinia()] } });
  await vi.waitFor(() => expect(w.text()).not.toContain("Chargement"));
  return w;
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

describe("App : lecture d'IndexedDB", () => {
  test("rien d'autre que « Chargement… » avant la fin de la lecture", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    const router = makeRouter(createMemoryHistory());
    router.push("/donnees");
    await router.isReady();
    const w = mount(App, { global: { plugins: [router, createPinia()] } });
    expect(w.text()).toContain("Chargement");
    expect(w.text()).not.toContain("Aucun bundle");
    await vi.waitFor(() => expect(w.text()).toContain("Aucun bundle"));
  });
});
