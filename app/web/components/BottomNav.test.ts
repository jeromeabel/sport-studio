// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import { makeRouter } from "../router";
import BottomNav from "./BottomNav.vue";

async function show(path: string) {
  const router = makeRouter(createMemoryHistory());
  await router.push(path);
  await router.isReady();
  const w = mount(BottomNav, { global: { plugins: [router, createPinia()] } });
  return { w, router };
}

describe("BottomNav", () => {
  test("quatre onglets : Accueil, Séances, Progrès, Paramètres, chacun avec icône et libellé", async () => {
    const { w } = await show("/");
    const tabs = w.findAll("a");
    expect(tabs.map((a) => a.text())).toEqual(["Accueil", "Séances", "Progrès", "Paramètres"]);
    expect(tabs.map((a) => a.attributes("href"))).toEqual([
      "/",
      "/exercices",
      "/suivi",
      "/parametres",
    ]);
    for (const a of tabs) {
      expect(a.find("svg").exists()).toBe(true);
      expect(a.classes()).toContain("min-h-14");
    }
  });

  test("l'onglet de la page : accent, gras, aria-current ; les autres atténués", async () => {
    const { w } = await show("/exercices");
    const [home, exos] = w.findAll("a");
    expect(exos!.attributes("aria-current")).toBe("page");
    expect(exos!.classes()).toEqual(expect.arrayContaining(["text-accent", "font-semibold"]));
    expect(home!.attributes("aria-current")).toBeUndefined();
    expect(home!.classes()).toContain("text-muted-foreground");
  });

  test("un onglet ouvre sa page", async () => {
    const { w, router } = await show("/");
    await w.get("[data-testid=tab-settings]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("settings");
  });

  test("aucun bouton plein", async () => {
    const { w } = await show("/");
    expect(w.findAll('[data-variant="default"]')).toHaveLength(0);
  });
});
