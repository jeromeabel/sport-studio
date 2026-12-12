// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SeancesView from "./SeancesView.vue";

const bundle: Bundle = {
  ...bundleFixture,
  seances: bundleFixture.seances.map((s) =>
    s.slug === "renfo"
      ? { ...s, type: "renfo", minutes: 30 }
      : s.slug === "mixte"
        ? { ...s, type: "renfo" }
        : s,
  ),
};

async function mountView() {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => "2026-11-23";
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/exercices");
  await router.isReady();
  const w = mount(SeancesView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

describe("SeancesView", () => {
  beforeEach(() => localStorage.clear());

  test("groupées par type, sans type → Autres, minutes affichées", async () => {
    const w = await mountView();
    const groups = w.findAll("[data-testid=group]");
    expect(groups.map((g) => g.get("h2").text())).toEqual(["Renfo", "Autres"]);
    expect(groups[0]!.text()).toContain("Renfo");
    expect(groups[0]!.text()).toContain("30 min");
    expect(groups[0]!.text()).toContain("Mixte");
    expect(groups[1]!.text()).toContain("Bureau");
  });

  test("premier niveau : pas de retour ; « Programme » en tête quand il y en a un", async () => {
    const w = await mountView();
    expect(w.find("[data-testid=back]").exists()).toBe(false);
    expect(w.get("[data-testid=programme-link]").attributes("href")).toBe("/programme");
  });

  test("puce Favoris filtre", async () => {
    localStorage.setItem("favoris", JSON.stringify(["bureau"]));
    const w = await mountView();
    const chip = w.get("[data-testid=chip-favoris]");
    await chip.trigger("click");
    expect(chip.attributes("aria-pressed")).toBe("true");
    expect(w.findAll("[data-testid=seance-link]").map((l) => l.text())).toEqual(["Bureau"]);
  });

  test("plus de pied : pas de navigation sous la liste", async () => {
    const w = await mountView();
    expect(w.find("nav").exists()).toBe(false);
  });
});

test("le filtre se lit « Favoris », sans ★ dans le texte, bord franc", async () => {
  const w = await mountView();
  const chip = w.get("[data-testid=chip-favoris]");
  expect(chip.text()).toBe("Favoris");
  expect(chip.text()).not.toContain("★");
  expect(chip.classes()).toContain("border-border-strong");
  expect(chip.classes()).toContain("rounded-lg");
  expect(chip.classes()).toContain("min-h-12");
  expect(chip.classes()).not.toContain("rounded-full");
  expect(chip.find("svg").exists()).toBe(true);
});
