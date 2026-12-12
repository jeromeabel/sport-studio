// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SettingsView from "./SettingsView.vue";

async function mountView() {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-10";
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/parametres");
  await router.isReady();
  const w = mount(SettingsView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

beforeEach(() => localStorage.clear());

describe("SettingsView", () => {
  test("un seul écran : quatre groupes, version, pas de bouton plein", async () => {
    const w = await mountView();
    expect(w.findAll("h2").map((h) => h.text())).toEqual([
      "Téléphone",
      "Séance",
      "Affichage",
      "Impression",
    ]);
    expect(w.findAll("h2").every((h) => h.classes().includes("section-label"))).toBe(true);
    expect(w.get("[data-testid=version]").text()).toMatch(/^Version \S+/);
    expect(w.find("[data-size=primary-action]").exists()).toBe(false);
    expect(w.find("input[type=checkbox]").exists()).toBe(false);
  });

  test("Téléphone : deux rangées vers Données, la valeur courante à droite", async () => {
    const w = await mountView();
    const rows = w.get("[data-testid=group-phone]").findAll("a");
    expect(rows.map((a) => a.attributes("href"))).toEqual([
      "/parametres/donnees",
      "/parametres/donnees",
    ]);
    expect(rows.map((a) => a.text())).toEqual([
      "Importer les séancesAucun fichier",
      "Exporter le journalVide",
    ]);
    expect(rows.every((a) => a.classes().includes("min-h-14"))).toBe(true);
  });

  test("Impression : trois liens directs vers les vues d'impression", async () => {
    const w = await mountView();
    const links = w.get("[data-testid=print-links]").findAll("a");
    expect(links.map((a) => a.text())).toEqual([
      "Fiches séance",
      "Calendrier du mois",
      "Fiche du jour",
    ]);
    expect(links.map((a) => a.attributes("href"))).toEqual([
      "/imprimer/seances",
      "/imprimer/mois",
      "/imprimer/jour",
    ]);
  });

  test("conseils : quatre bascules, sources grisées quand Conseils est coupé", async () => {
    const w = await mountView();
    const box = (id: string) => w.get(`[data-testid=conseil-${id}]`);
    expect(["all", "moi", "soignant", "coach"].map((id) => box(id).attributes("role"))).toEqual([
      "switch",
      "switch",
      "switch",
      "switch",
    ]);
    expect(box("all").attributes("aria-checked")).toBe("true");
    expect(box("moi").attributes("disabled")).toBeUndefined();
    await box("all").trigger("click");
    await flushPromises();
    expect(box("all").attributes("aria-checked")).toBe("false");
    for (const id of ["moi", "soignant", "coach"]) {
      expect(box(id).attributes("disabled")).toBeDefined();
    }
    expect(JSON.parse(localStorage.getItem("conseils")!).all).toBe(false);
  });

  test("Thème : segmenté, choisir Sombre écrit localStorage.theme", async () => {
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
  });

  test("son et vibration : deux bascules de 48 px au moins, l'état écrit en texte", async () => {
    const w = await mountView();
    for (const id of ["sound", "vibration"]) {
      const b = w.get(`[data-testid=${id}]`);
      expect(b.attributes("role")).toBe("switch");
      expect(b.attributes("aria-checked")).toBe("true");
      expect(b.classes()).toContain("min-h-14");
      expect(b.text()).toContain("Oui");
    }
    await w.get("[data-testid=sound]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=sound]").attributes("aria-checked")).toBe("false");
    expect(w.get("[data-testid=sound]").text()).toContain("Non");
  });

  test("« Ajuster les doses sur le téléphone » : coupé par défaut, basculer l'écrit", async () => {
    const w = await mountView();
    const box = w.get("[data-testid=adjust-pref]");
    expect(box.attributes("aria-checked")).toBe("false");
    expect(box.text()).toContain("Ajuster les doses sur le téléphone");
    await box.trigger("click");
    await flushPromises();
    expect(localStorage.getItem("ajuster-doses")).toBe("true");
  });

  test("« Bouton Imprimer sur chaque jour » : coupé par défaut, basculer l'écrit", async () => {
    const w = await mountView();
    const box = w.get("[data-testid=print-day-pref]");
    expect(box.attributes("aria-checked")).toBe("false");
    await box.trigger("click");
    await flushPromises();
    expect(localStorage.getItem("imprimer-jour")).toBe("true");
  });

  test("« Minuteur » : Chiffres par défaut, Anneau l'écrit", async () => {
    const w = await mountView();
    const pref = w.get("[data-testid=timer-pref]");
    expect(pref.text()).toContain("Minuteur");
    expect(pref.findAll("button").map((b) => b.text())).toEqual(["Chiffres", "Anneau"]);
    expect(pref.get("[data-testid=seg-chiffres]").attributes("aria-pressed")).toBe("true");
    await pref.get("[data-testid=seg-anneau]").trigger("click");
    await flushPromises();
    expect(localStorage.getItem("minuteur")).toBe("anneau");
    expect(pref.get("[data-testid=seg-anneau]").attributes("aria-pressed")).toBe("true");
  });
});
