// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, describe, expect, test, vi } from "vitest";
import * as print from "../../domain/print";
import { PRINT_CAUTION, PRINT_SAFETY } from "../../domain/print";
import { createMemoryHistory } from "vue-router";
import { printBundle } from "../../test/fixtures/print-bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import PrintDay from "./PrintDay.vue";

async function mountView(url: string, withBundle = true, bundle = printBundle) {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-25";
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  if (withBundle) store.bundle = bundle;
  const router = makeRouter(createMemoryHistory());
  await router.push(url);
  await router.isReady();
  const w = mount(PrintDay, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

describe("PrintDay", () => {
  afterEach(() => vi.restoreAllMocks());

  test("passe sous-titre et lignes hautes à pickColumns", async () => {
    const spy = vi.spyOn(print, "pickColumns");
    await mountView("/imprimer/jour/lun");
    const [seances] = spy.mock.calls[0]!;
    expect(seances[0]![0]).toMatchObject({ subtitle: true, tallRows: 1 });
  });

  test("lundi : avertissement caution et pied de sécurité dans tfoot", async () => {
    const { w } = await mountView("/imprimer/jour/lun");
    expect(w.text()).toContain(PRINT_CAUTION);
    const foot = w.get("tfoot").text();
    for (const line of PRINT_SAFETY) expect(foot).toContain(line);
  });

  test("sans jour : une fiche par jour prévu", async () => {
    const { w } = await mountView("/imprimer/jour");
    const sheets = w.findAll(".print-sheet");
    expect(sheets).toHaveLength(4);
    expect(sheets.map((s) => s.get("h1").text())).toEqual([
      "Lundi",
      "Mercredi",
      "Vendredi",
      "Samedi",
    ]);
    expect(w.get("[data-testid=print-root]").attributes("data-days")).toBe("lun,mer,ven,sam");
  });

  test("un jour : semaines du bloc, étape, pied, ni programme ni case", async () => {
    const { w } = await mountView("/imprimer/jour/lun");
    expect(w.findAll(".print-sheet")).toHaveLength(1);
    const t = w.text();
    expect(t).toContain("semaines 1 à 2");
    expect(t).toContain("squat");
    expect(t).toContain("Douleur > 3/10 : on arrête l'exercice, pas la séance.");
    expect(t).not.toContain("P ·");
    expect(w.find(".print-meta").text()).not.toMatch(/\bP\b/);
    expect(w.find(".print-box").exists()).toBe(false);
    expect(t).not.toContain("Pausée");
  });

  test("mercredi : activité puis pause bureau", async () => {
    const { w } = await mountView("/imprimer/jour/mer");
    const t = w.text();
    expect(t.indexOf("Marche")).toBeGreaterThanOrEqual(0);
    expect(t.indexOf("Bureau")).toBeGreaterThan(t.indexOf("Marche"));
  });

  test("?semaine=3 : dose du bloc 2 et semaines 3 à 4", async () => {
    const { w } = await mountView("/imprimer/jour/lun?semaine=3");
    expect(w.text()).toContain("3 × 12 rép.");
    expect(w.text()).toContain("semaines 3 à 4");
  });

  test("paramètres invalides : toutes les fiches, semaine courante", async () => {
    const { w } = await mountView("/imprimer/jour/xyz?semaine=99");
    expect(w.findAll(".print-sheet")).toHaveLength(4);
    expect(w.text()).toContain("semaines 1 à 2");
  });

  test("jour sans fiche : toutes les fiches", async () => {
    const { w } = await mountView("/imprimer/jour/jeu");
    expect(w.findAll(".print-sheet")).toHaveLength(4);
  });

  test("sans bundle : lien vers Données", async () => {
    const { w } = await mountView("/imprimer/jour", false);
    expect(w.text()).toContain("Importer d'abord un bundle (écran Données).");
    expect(w.find(".print-sheet").exists()).toBe(false);
  });

  test("bundle sans programme : message", async () => {
    const { w } = await mountView("/imprimer/jour", true, { ...printBundle, programme: null });
    expect(w.text()).toContain("Aucun programme dans le bundle.");
    expect(w.find(".print-sheet").exists()).toBe(false);
  });
});
