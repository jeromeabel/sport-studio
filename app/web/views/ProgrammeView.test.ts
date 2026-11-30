// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import ProgrammeView from "./ProgrammeView.vue";

/** Fixture : lun renfo (principal) + marche optionnelle ; semaine 2 : `changed` sur renfo. */
const withOptional: Bundle = {
  ...bundleFixture,
  programme: {
    ...programmeFixture,
    schedule: programmeFixture.schedule.map((w) => ({
      ...w,
      days: {
        lun: {
          items: [
            { activity: "marche", label: "Marche" },
            { seance: "renfo", main: true },
          ],
        },
      },
    })),
  },
};

async function mountProgramme(today: string, bundle: Bundle = withOptional) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => today;
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/programme");
  await router.isReady();
  const w = mount(ProgrammeView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

describe("Vue Programme", () => {
  test("titre, objectif et semaines de la courante à la dernière", async () => {
    const { w } = await mountProgramme("2026-11-11");
    expect(w.get("h1").text()).toBe("Programme");
    expect(w.text()).toContain("Régularité");
    const heads = w.findAll('[data-testid="week"] h2').map((h) => h.text());
    expect(heads).toEqual([
      "Semaine 2/4 · du 09/11",
      "Semaine 3/4 · du 16/11",
      "Semaine 4/4 · du 23/11",
    ]);
  });

  test("jour : séance en lien, optionnel, repos, changé", async () => {
    const { w, router } = await mountProgramme("2026-11-11");
    const week2 = w.findAll('[data-testid="week"]')[0]!;
    const days = week2.findAll("li[data-day]");
    expect(days).toHaveLength(7);
    const lun = days[0]!;
    expect(lun.text()).toContain("lun");
    const link = lun.get("a");
    expect(link.text()).toBe("Renfo");
    expect(link.attributes("href")).toBe(
      router.resolve({ name: "seance", params: { slug: "renfo" }, query: { date: "2026-11-09" } })
        .href,
    );
    expect(lun.text()).toContain("Marche");
    expect(lun.text()).toContain("optionnel");
    expect(lun.text()).toContain("changé");
    expect(days[1]!.text()).toContain("Repos");
    expect(days[1]!.text()).not.toContain("changé");
    // Semaine 3 : pas de changement.
    expect(w.findAll('[data-testid="week"]')[1]!.text()).not.toContain("changé");
  });

  test("programme fini : « Programme terminé. »", async () => {
    const { w } = await mountProgramme("2026-12-10");
    expect(w.findAll('[data-testid="week"]')).toHaveLength(0);
    expect(w.text()).toContain("Programme terminé.");
  });

  test("sans programme : « Aucun programme. »", async () => {
    const { w } = await mountProgramme("2026-11-11", { ...bundleFixture, programme: null });
    expect(w.text()).toContain("Aucun programme.");
  });

  test("lien « Accueil » en tête, cible ≥ 48 px", async () => {
    const { w, router } = await mountProgramme("2026-11-11");
    const back = w.findAll("a")[0]!;
    expect(back.text()).toContain("Accueil");
    expect(back.attributes("href")).toBe(router.resolve({ name: "home" }).href);
    expect(back.classes()).toContain("min-h-12");
  });
});
