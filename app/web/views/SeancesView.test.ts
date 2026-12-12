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

describe("SeancesView (page « Exercices »)", () => {
  beforeEach(() => localStorage.clear());

  test("titre « Exercices » ; séances en grille : titre, durée et nombre d'exos", async () => {
    const w = await mountView();
    expect(w.get("h1").text()).toBe("Exercices");
    const tiles = w.get("[data-testid=hub-seances]").findAll("[data-testid=seance-link]");
    expect(tiles.length).toBe(bundle.seances.length);
    const renfo = tiles.find((t) => t.attributes("href") === "/seance/renfo")!;
    expect(renfo.text()).toContain("Renfo");
    expect(renfo.text()).toContain("30 min");
    expect(renfo.text()).toMatch(/\d+ exos?/);
    expect(renfo.find("[data-testid=tile-cover]").exists()).toBe(true);
    // Sans type : pas de couverture, l'icône sur la surface.
    const bureau = tiles.find((t) => t.attributes("href") === "/seance/bureau")!;
    expect(bureau.find("[data-testid=tile-cover]").exists()).toBe(false);
    expect(bureau.find("svg").exists()).toBe(true);
  });

  test("puces de type : « Toutes » choisie, un type filtre, sans type → « Autres »", async () => {
    const w = await mountView();
    const chips = w.findAll("[data-testid^=chip-]");
    expect(chips.map((c) => c.text())).toEqual(["Toutes", "Renfo", "Autres"]);
    expect(chips[0]!.attributes("aria-pressed")).toBe("true");
    await chips[1]!.trigger("click");
    expect(chips[1]!.attributes("aria-pressed")).toBe("true");
    expect(chips[0]!.attributes("aria-pressed")).toBe("false");
    expect(w.findAll("[data-testid=seance-link]").map((l) => l.attributes("href"))).toEqual([
      "/seance/renfo",
      "/seance/mixte",
    ]);
    await w.get("[data-testid=chip-autres]").trigger("click");
    expect(w.findAll("[data-testid=seance-link]").map((l) => l.attributes("href"))).toContain(
      "/seance/bureau",
    );
    expect(w.findAll("[data-testid=seance-link]").map((l) => l.attributes("href"))).not.toContain(
      "/seance/renfo",
    );
  });

  test("premier niveau : pas de retour ; « Programme » en tête quand il y en a un", async () => {
    const w = await mountView();
    expect(w.find("[data-testid=back]").exists()).toBe(false);
    expect(w.get("[data-testid=programme-link]").attributes("href")).toBe("/programme");
    // Lot 14d : où on en est, pas « Les semaines à venir » ; la section s'appelle « Catalogue ».
    expect(w.get("[data-testid=programme-link]").text()).not.toContain("Les semaines à venir");
    expect(w.get("[data-testid=programme-link]").text()).toMatch(
      /Semaine \d+ sur \d+|Commence le|Terminé/,
    );
    expect(w.get("[data-testid=hub-exos] h2").text()).toBe("Catalogue");
    expect(w.findAll("[data-testid=exo-link] [data-testid=posture-slot]").length).toBeGreaterThan(
      0,
    );
  });

  // Lot 14e : « Suivi » sous « Programme », mène au calendrier, dit un fait.
  test("« Suivi » sous « Programme » → calendrier", async () => {
    const w = await mountView();
    const link = w.get("[data-testid=follow-link]");
    expect(link.attributes("href")).toBe("/calendrier");
    expect(link.text()).toMatch(/Suivi.*(jours? tenus? sur \d|cette semaine|Calendrier des jours)/);
  });

  test("favorites d'abord, marquées d'une étoile ; plus de puce « Favoris »", async () => {
    localStorage.setItem("favoris", JSON.stringify(["bureau"]));
    const w = await mountView();
    expect(w.find("[data-testid=chip-favoris]").exists()).toBe(false);
    const tiles = w.findAll("[data-testid=seance-link]");
    expect(tiles[0]!.attributes("href")).toBe("/seance/bureau");
    expect(tiles[0]!.get("[data-testid=tile-favorite]").text()).toBe("Favori");
    expect(w.findAll("[data-testid=tile-favorite]").length).toBe(1);
  });

  test("catalogue : groupes par type repliés, chaque exercice ouvre sa fiche", async () => {
    const w = await mountView();
    const groups = w.get("[data-testid=hub-exos]").findAll("[data-testid=exo-group]");
    expect(groups.map((g) => g.get("summary").text())).toEqual(["Renfo5", "Souplesse1"]);
    expect(groups[0]!.attributes("open")).toBeUndefined();
    const links = groups[0]!.findAll("[data-testid=exo-link]");
    expect(links.map((l) => l.text())).toEqual([
      "Chaise contre le mur",
      "Corde à sauter",
      "Écarté à l'élastique",
      "Pompe",
      "Tirage à l'élastique",
    ]);
    expect(links[3]!.attributes("href")).toBe("/exercice/pompe");
  });

  test("plus de pied : pas de navigation sous la liste", async () => {
    const w = await mountView();
    expect(w.find("nav").exists()).toBe(false);
  });
});

test("une puce de type : texte seul, bord franc, cible de 48 px", async () => {
  const w = await mountView();
  const chip = w.get("[data-testid=chip-renfo]");
  expect(chip.text()).toBe("Renfo");
  expect(chip.classes()).toContain("border-border-strong");
  expect(chip.classes()).toContain("rounded-lg");
  expect(chip.classes()).toContain("min-h-12");
  expect(chip.classes()).not.toContain("rounded-full");
});
