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

/** Fixture : 2 nov. → 29 nov. ; lun et jeu renfo, mer marche ; semaine 2 : `changed` sur renfo. */
const withRules: Bundle = {
  ...bundleFixture,
  programme: {
    ...programmeFixture,
    rules: [{ title: "Jambes", items: ["Un jour entre deux séances dures"] }],
    schedule: programmeFixture.schedule.map((w) => ({
      ...w,
      days: {
        lun: { items: [{ seance: "renfo", main: true }] },
        mer: { items: [{ activity: "marche", label: "Marche" }] },
        jeu: { items: [{ seance: "renfo", main: true }] },
      },
    })),
  },
};

async function mountProgramme(today: string, bundle: Bundle = withRules) {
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
  test("objectif, période et barre d'avancement", async () => {
    const { w } = await mountProgramme("2026-11-02");
    expect(w.get("h1").text()).toBe("Programme");
    expect(w.get('[data-testid="objectif"]').text()).toBe("Régularité");
    expect(w.get('[data-testid="periode"]').text()).toBe("2 nov. → 29 nov. · 4 semaines");
    const segs = w.get('[data-testid="avancement"]').findAll("[data-on]");
    expect(segs.map((s) => s.attributes("data-on"))).toEqual(["true", "false", "false", "false"]);
  });

  test("Semaine 2 sur 4, sans lien vers le calendrier", async () => {
    const { w } = await mountProgramme("2026-11-11");
    expect(w.text()).toContain("Semaine 2 sur 4");
    const segs = w.get('[data-testid="avancement"]').findAll("[data-on]");
    expect(segs.map((s) => s.attributes("data-on"))).toEqual(["true", "true", "false", "false"]);
    expect(w.text()).not.toContain("Calendrier");
  });

  test("Chaque semaine : séance avec jours et durée, lien vers la séance", async () => {
    const { w } = await mountProgramme("2026-11-11");
    expect(w.text()).toContain("Chaque semaine");
    const line = w.findAll('[data-testid="ligne"]').find((l) => l.text().includes("lun, jeu"))!;
    expect(line.text()).toMatch(/lun, jeu · \d+ min/);
    expect(line.get("a").attributes("href")).toBe("/seance/renfo?lire=1");
  });

  test("activité sans lien", async () => {
    const { w } = await mountProgramme("2026-11-11");
    const line = w.findAll('[data-testid="ligne"]').find((l) => l.text().includes("Marche"))!;
    expect(line.text()).toContain("mer");
    expect(line.find("a").exists()).toBe(false);
  });

  test("Ce qui change : semaine et texte, absent sans changement", async () => {
    const { w } = await mountProgramme("2026-11-11");
    expect(w.text()).toContain("Ce qui change");
    const rows = w.findAll('[data-testid="changement"]');
    expect(rows).toHaveLength(1);
    const [week, text] = rows[0]!.findAll("span").map((x) => x.text());
    expect(week).toBe("Semaine 2");
    expect(text).toBe("Pompes 3 × 12 rép. · repos 60 s");
    const none: Bundle = {
      ...withRules,
      programme: {
        ...withRules.programme!,
        schedule: withRules.programme!.schedule.map((s) => ({ ...s, changed: [] })),
      },
    };
    const { w: w2 } = await mountProgramme("2026-11-11", none);
    expect(w2.text()).not.toContain("Ce qui change");
  });

  test("après la fin : barre entièrement pleine, « Programme terminé »", async () => {
    const { w } = await mountProgramme("2026-12-10");
    expect(w.text()).toContain("Programme terminé le 29 nov.");
    const segs = w.get('[data-testid="avancement"]').findAll("[data-on]");
    expect(segs.map((s) => s.attributes("data-on"))).toEqual(["true", "true", "true", "true"]);
  });

  test("Règles", async () => {
    const { w } = await mountProgramme("2026-11-11");
    expect(w.text()).toContain("Règles");
    expect(w.text()).toContain("Jambes");
    const d = w.get('[data-testid="regle"]');
    expect(d.get("summary").text()).toBe("Jambes (1)");
    expect(d.attributes("open")).toBeUndefined();
    expect(d.text()).toContain("Un jour entre deux séances dures");
  });

  test("programme fini : terminé, pas de Chaque semaine", async () => {
    const { w } = await mountProgramme("2026-12-10");
    expect(w.text()).toContain("Programme terminé le 29 nov.");
    expect(w.text()).not.toContain("Chaque semaine");
    expect(w.text()).toContain("Règles");
  });

  test("avant le début : Commence le", async () => {
    const { w } = await mountProgramme("2026-10-20");
    expect(w.text()).toContain("Commence le 2 nov.");
    expect(w.text()).toContain("Chaque semaine");
  });

  test("sans programme : Aucun programme.", async () => {
    const { w } = await mountProgramme("2026-11-11", { ...bundleFixture, programme: null });
    expect(w.text()).toContain("Aucun programme.");
  });

  test("la grille d'abord, puis la semaine type (lot 20)", async () => {
    const { w } = await mountProgramme("2026-11-11");
    const text = w.text();
    expect(text.indexOf("Semaine par semaine")).toBeLessThan(text.indexOf("Chaque semaine"));
    expect(text).not.toContain("Se modifie à l'ordinateur.");
  });
});

describe("Grille semaine par semaine", () => {
  test("une ligne par semaine, sept cases, semaine en cours en contour", async () => {
    const { w } = await mountProgramme("2026-11-11");
    const rows = w.findAll('[data-testid="grille-semaine"]');
    expect(rows).toHaveLength(4);
    expect(rows[0]!.findAll('[data-testid="grille-case"]')).toHaveLength(7);
    expect(rows.map((r) => r.attributes("data-current"))).toEqual([
      "false",
      "true",
      "false",
      "false",
    ]);
    expect(rows[1]!.classes()).toContain("border-foreground");
  });

  test("cases nommées pour les lecteurs d'écran", async () => {
    const { w } = await mountProgramme("2026-11-11");
    const cases = w.findAll('[data-testid="grille-case"]');
    expect(cases[0]!.attributes("aria-label")).toBe("lun : Renfo, prévu");
    expect(cases[1]!.attributes("aria-label")).toBe("mar : libre");
  });

  test("absente après la fin ou sans programme ne plante pas", async () => {
    const { w } = await mountProgramme("2026-11-11", { ...bundleFixture, programme: null });
    expect(w.find('[data-testid="grille"]').exists()).toBe(false);
  });
});
