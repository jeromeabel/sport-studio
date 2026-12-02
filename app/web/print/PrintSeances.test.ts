// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import { printBundle } from "../../test/fixtures/print-bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import { PRINT_SAFETY } from "../../domain/print";
import PrintSeances from "./PrintSeances.vue";

async function mountView(url: string, withBundle = true) {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-25";
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  if (withBundle) store.bundle = printBundle;
  const router = makeRouter(createMemoryHistory());
  await router.push(url);
  await router.isReady();
  const w = mount(PrintSeances, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

describe("PrintSeances", () => {
  test("une fiche par séance, bureau (rapide) en dernier", async () => {
    const { w } = await mountView("/imprimer/seances");
    const sheets = w.findAll(".print-sheet");
    expect(sheets).toHaveLength(3);
    expect(sheets[0]!.text()).toContain("Renfo");
    expect(sheets[2]!.text()).toContain("Bureau");
    expect(sheets[0]!.text()).toContain("Lun · Ven");
    expect(sheets[0]!.text()).toContain("semaines 1 à 2");
    expect(sheets[0]!.text()).not.toContain("P · semaine 1/4");
    expect(w.find(".print-box").exists()).toBe(false);
    expect(w.text()).not.toContain("①");
    for (const s of sheets) for (const t of PRINT_SAFETY) expect(s.text()).toContain(t);
    const cards = sheets[0]!.findAll(".print-card");
    const squat = cards.find((c) => c.text().includes("Squat"))!;
    expect(squat.text()).toContain("Lun");
    const gain = cards.find((c) => c.text().includes("Gainage"))!;
    expect(gain.find(".print-days").exists()).toBe(false);
  });

  test("?semaine=3 : dose du bloc 2 ; invalide : semaine courante", async () => {
    const r3 = await mountView("/imprimer/seances?semaine=3");
    expect(r3.w.text()).toContain("3 × 12 rép.");
    const bad = await mountView("/imprimer/seances?semaine=99");
    expect(bad.w.text()).toContain("semaines 1 à 2");
    expect(bad.w.text()).toContain("3 × 10 pompes");
    const abc = await mountView("/imprimer/seances?semaine=abc");
    expect(abc.w.text()).toContain("semaines 1 à 2");
  });

  test("paused absente, prudence en texte, compteur d'images", async () => {
    const { w } = await mountView("/imprimer/seances");
    expect(w.text()).not.toContain("Pausée");
    expect(w.text()).toContain("⚠ Prudence : passer à la moindre douleur");
    expect(w.get("[data-testid=print-root]").attributes("data-images-expected")).toBe("1");
  });

  test("aujourd'hui avant le programme, sans ?semaine : semaine 1", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    appDeps.today = () => "2026-01-01";
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    store.bundle = printBundle;
    const router = makeRouter(createMemoryHistory());
    await router.push("/imprimer/seances");
    await router.isReady();
    const w = mount(PrintSeances, { global: { plugins: [router] } });
    await flushPromises();
    expect(w.text()).toContain("semaines 1 à 2");
    expect((w.get("[data-testid=print-select]").element as HTMLSelectElement).value).toBe("1");
  });

  test("sans bundle : message d'import", async () => {
    const { w } = await mountView("/imprimer/seances", false);
    expect(w.text()).toContain("Importer d'abord un bundle (écran Données).");
    expect(w.find(".print-sheet").exists()).toBe(false);
  });

  test("sans programme : fiches de base, pas de semaine", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    appDeps.today = () => "2026-11-25";
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    store.bundle = { ...printBundle, programme: null };
    const router = makeRouter(createMemoryHistory());
    await router.push("/imprimer/seances?semaine=2");
    await router.isReady();
    const w = mount(PrintSeances, { global: { plugins: [router] } });
    await flushPromises();
    expect(w.findAll(".print-sheet")).toHaveLength(3);
    expect(w.text()).not.toContain("semaine");
  });

  test("séance toute en pause : fiche avec « Rien à faire »", async () => {
    appDeps.db = makeDb(crypto.randomUUID());
    appDeps.today = () => "2026-11-25";
    setActivePinia(createPinia());
    const store = useAppStore();
    await store.load();
    store.bundle = {
      ...printBundle,
      seances: [
        {
          slug: "z",
          title: "Zéro",
          phases: [{ title: "P", steps: [{ id: "a", label: "A", status: "paused" }] }],
        },
      ],
    };
    const router = makeRouter(createMemoryHistory());
    await router.push("/imprimer/seances");
    await router.isReady();
    const w = mount(PrintSeances, { global: { plugins: [router] } });
    await flushPromises();
    expect(w.text()).toContain("Zéro");
    expect(w.text()).toContain("Rien à faire cette semaine.");
  });
});
