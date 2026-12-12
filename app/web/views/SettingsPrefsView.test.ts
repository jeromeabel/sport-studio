// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SettingsPrefsView from "./SettingsPrefsView.vue";

async function mountView() {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-10";
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/parametres/reglages");
  await router.isReady();
  const w = mount(SettingsPrefsView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

describe("SettingsPrefsView", () => {
  test("réglages des conseils : quatre cases, sources grisées quand Conseils est décoché", async () => {
    localStorage.clear();
    const w = await mountView();
    const box = (id: string) => w.get(`[data-testid=conseil-${id}]`);
    expect(
      ["all", "moi", "soignant", "coach"].map((id) =>
        w.find(`[data-testid=conseil-${id}]`).exists(),
      ),
    ).toEqual([true, true, true, true]);
    expect(box("moi").attributes("disabled")).toBeUndefined();
    await box("all").setValue(false);
    for (const id of ["moi", "soignant", "coach"]) {
      expect(box(id).attributes("disabled")).toBeDefined();
    }
    expect(JSON.parse(localStorage.getItem("conseils")!).all).toBe(false);
    localStorage.clear();
  });

  test("Affichage : segmenté, choisir Sombre écrit localStorage.theme", async () => {
    localStorage.clear();
    const w = await mountView();
    expect(w.findAll("[data-testid=theme-pref] [data-testid^=seg-]").map((b) => b.text())).toEqual([
      "Système",
      "Sombre",
      "Clair",
    ]);
    await w.get("[data-testid=seg-dark]").trigger("click");
    await flushPromises();
    expect(JSON.parse(localStorage.getItem("theme")!)).toEqual({ mode: "dark" });
    expect(w.get("[data-testid=seg-dark]").attributes("aria-pressed")).toBe("true");
    expect(w.get("[data-testid=seg-system]").attributes("aria-pressed")).toBe("false");
    localStorage.clear();
  });

  test("son et vibration : deux cases", async () => {
    const w = await mountView();
    expect(w.find("[data-testid=sound]").exists()).toBe(true);
    expect(w.find("[data-testid=vibration]").exists()).toBe(true);
  });

  test("« Ajuster les doses sur le téléphone » : coupé par défaut, cocher l'écrit", async () => {
    localStorage.clear();
    const w = await mountView();
    const box = w.get("[data-testid=adjust-pref]");
    expect((box.element as HTMLInputElement).checked).toBe(false);
    expect(box.element.closest("label")!.textContent).toContain(
      "Ajuster les doses sur le téléphone",
    );
    await box.setValue(true);
    await flushPromises();
    expect(localStorage.getItem("ajuster-doses")).toBe("true");
    localStorage.clear();
  });

  test("« Minuteur » : Chiffres par défaut, Anneau l'écrit", async () => {
    localStorage.clear();
    const w = await mountView();
    const pref = w.get("[data-testid=timer-pref]");
    expect(pref.text()).toContain("Minuteur");
    expect(pref.findAll("button").map((b) => b.text())).toEqual(["Chiffres", "Anneau"]);
    expect(pref.get("[data-testid=seg-chiffres]").attributes("aria-pressed")).toBe("true");
    await pref.get("[data-testid=seg-anneau]").trigger("click");
    await flushPromises();
    expect(localStorage.getItem("minuteur")).toBe("anneau");
    expect(pref.get("[data-testid=seg-anneau]").attributes("aria-pressed")).toBe("true");
    localStorage.clear();
  });
});
