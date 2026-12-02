// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { PRINT_SAFETY } from "../../domain/print";
import { printBundle } from "../../test/fixtures/print-bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import PrintMonth from "./PrintMonth.vue";

const withRules: Bundle = {
  ...printBundle,
  programme: {
    ...printBundle.programme!,
    rules: [{ title: "Règles", items: ["Repos 60 s"] }],
  },
};

async function mountView(url: string, bundle: Bundle | null = withRules) {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-25";
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  if (bundle) store.bundle = bundle;
  const router = makeRouter(createMemoryHistory());
  await router.push(url);
  await router.isReady();
  const w = mount(PrintMonth, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

describe("PrintMonth", () => {
  test("décembre : titre, objectif, bloc 2, pied de sécurité sans règles", async () => {
    const w = await mountView("/imprimer/mois/2026-12");
    expect(w.text()).toContain("Sport — décembre 2026");
    expect(w.text()).toContain("★ bloc 2");
    expect(w.text()).not.toContain("Repos 60 s");
    expect(w.find(".print-rules").exists()).toBe(false);
    for (const t of PRINT_SAFETY) expect(w.get(".print-foot").text()).toContain(t);
    expect(w.get("header").text()).not.toContain("P ·");
    expect(w.get("header .print-meta").text()).toBe("g");
    const mer = w.findAll(".print-cell").filter((c) => c.text().includes("Marche"))[0]!;
    expect(mer.findAll(".print-box")).toHaveLength(1);
    expect(mer.get("li.print-main").text()).toContain("Marche");
    expect(mer.get(".print-box").element.closest("li")!.textContent).toContain("Marche");
    expect(w.findAll("tbody tr").length).toBeGreaterThanOrEqual(4);
  });

  test("paramètre invalide : mois de repli", async () => {
    const w = await mountView("/imprimer/mois/2026-13");
    expect(w.text()).toContain("Sport — novembre 2026");
  });

  test("sans programme", async () => {
    const w = await mountView("/imprimer/mois", { ...printBundle, programme: null });
    expect(w.text()).toContain("Aucun programme dans le bundle.");
  });

  test("sans bundle", async () => {
    const w = await mountView("/imprimer/mois", null);
    expect(w.text()).toContain("Importer d'abord un bundle (écran Données).");
  });
});
