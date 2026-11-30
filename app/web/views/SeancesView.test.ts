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
  await router.push("/seances");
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

  test("puce Favoris filtre", async () => {
    localStorage.setItem("favoris", JSON.stringify(["bureau"]));
    const w = await mountView();
    const chip = w.get("[data-testid=chip-favoris]");
    await chip.trigger("click");
    expect(chip.attributes("aria-pressed")).toBe("true");
    expect(w.findAll("[data-testid=seance-link]").map((l) => l.text())).toEqual(["Bureau"]);
  });

  test("pied : Calendrier et Données, plus de Journal", async () => {
    const w = await mountView();
    const links = w.findAll("nav a");
    expect(links.map((l) => l.text())).toEqual(["Calendrier", "Données"]);
    expect(links.map((l) => l.attributes("href"))).toEqual(["/calendrier", "/donnees"]);
  });
});
