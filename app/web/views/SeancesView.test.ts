// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test } from "vitest";
import { createMemoryHistory, RouterView } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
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

async function mountView(b: Bundle = bundle, journal: JournalEntry[] = []) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => "2026-11-23";
  await db.bundle.put({ id: "current", bundle: b, importedAt: "2026-11-01T08:00:00.000Z" });
  if (journal.length) await db.journal.bulkPut(journal);
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/exercices");
  await router.isReady();
  const w = mount(SeancesView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return w;
}

describe("SeancesView (page « Séances »)", () => {
  beforeEach(() => localStorage.clear());

  test("titre « Séances » ; séances en grille : titre, durée et nombre d'exos", async () => {
    const w = await mountView();
    expect(w.get("h1").text()).toBe("Séances");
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

  test("le programme d'abord ; le reste replié, avec son compte (lot 24)", async () => {
    const w = await mountView();
    const others = w.get("[data-testid=other-seances]");
    expect((others.element as HTMLDetailsElement).open).toBe(false);
    const hidden = others.findAll("[data-testid=seance-link]").map((l) => l.attributes("href"));
    expect(others.get("summary").text()).toBe(`Autres séances · ${hidden.length}`);
    expect(hidden).toContain("/seance/mixte");
    expect(hidden).not.toContain("/seance/renfo");
    expect(hidden).not.toContain("/seance/bureau"); // accès rapide
  });

  test("une favorite sort du repli ; sans programme ni accès rapide, pas de repli", async () => {
    localStorage.setItem("favoris", JSON.stringify(["mixte"]));
    const w = await mountView();
    expect(w.findAll("[data-testid=seance-link]")[0]!.attributes("href")).toBe("/seance/mixte");
    expect(w.find("[data-testid=other-seances] [href='/seance/mixte']").exists()).toBe(false);
    localStorage.clear();
    const bare = await mountView({
      ...bundle,
      programme: null,
      seances: bundle.seances.filter((s) => !s.quick && !s.daily),
    });
    expect(bare.find("[data-testid=other-seances]").exists()).toBe(false);
    expect(bare.findAll("[data-testid=seance-link]").length).toBeGreaterThan(1);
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

  test("premier niveau : pas de retour ; plus de rangée « Programme »", async () => {
    const w = await mountView();
    expect(w.find("[data-testid=back]").exists()).toBe(false);
    // Lot 17a : la rangée Programme vit sous Suivi ; ici, ni lien ni intertitre « Séances » en double.
    expect(w.find("[data-testid=programme-link]").exists()).toBe(false);
    expect(w.findAll("[data-testid=hub-seances] h2")).toHaveLength(0);
    expect(w.get("[data-testid=hub-exos] h2").text()).toBe("Catalogue");
    expect(w.findAll("[data-testid=exo-link] [data-testid=posture-slot]").length).toBeGreaterThan(
      0,
    );
  });

  // Lot 15 : « Suivi » retiré (c'était le calendrier, déjà à l'accueil) ; puces sur une ligne qui glisse (lot 20).
  test("pas de « Suivi » ; les puces tiennent sur une ligne qui glisse", async () => {
    const w = await mountView();
    expect(w.text()).not.toContain("Suivi");
    const group = w.get("[role=group]");
    expect(group.classes()).toContain("overflow-x-auto");
    expect(group.classes()).not.toContain("flex-wrap");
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
    // Dépliage sur place : ˅ (lot 21a).
    expect(groups[0]!.get("summary svg").classes()).toContain("lucide-chevron-down");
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
  expect(chip.get("span").classes()).toContain("border-border-strong");
  expect(chip.classes()).toContain("min-h-12");
});

describe("ordre et filtre (lot 20)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = "";
  });
  const titles = (w: Awaited<ReturnType<typeof mountView>>) =>
    w.findAll("[data-testid=seance-link] .font-semibold").map((t) => t.text());
  const tap = async (sel: string) => {
    document.querySelector<HTMLElement>(sel)!.click();
    await flushPromises();
  };

  test("trier : alphabétique, choix retenu, favorites toujours devant", async () => {
    localStorage.setItem("favoris", JSON.stringify(["renfo"]));
    const w = await mountView();
    const before = titles(w);
    await w.get("[data-testid=order-button]").trigger("click");
    await flushPromises();
    expect(
      [...document.querySelectorAll("[role=menuitemradio]")].map((x) => x.textContent?.trim()),
    ).toEqual(["Programme", "Alphabétique", "Récentes"]);
    await tap("[data-testid=order-alphabetique]");
    const [first, ...rest] = titles(w);
    expect(first).toBe("Renfo");
    expect(rest).toEqual(
      before.filter((t) => t !== "Renfo").sort((a, b) => a.localeCompare(b, "fr")),
    );
    expect(localStorage.getItem("ordre-seances")).toBe("alphabetique");
  });

  test("récentes : la dernière faite en tête, sa date à la place de la durée", async () => {
    localStorage.setItem("ordre-seances", "recentes");
    const w = await mountView(bundle, [
      {
        kind: "seance",
        id: "x",
        date: "2026-11-20",
        startedAt: "2026-11-20T08:00:00.000Z",
        seance: "mixte",
        durationSec: 600,
        note: "",
        steps: [],
      },
    ]);
    const tiles = w.findAll("[data-testid=seance-link]");
    expect(tiles[0]!.attributes("href")).toBe("/seance/mixte");
    expect(tiles[0]!.text()).toContain("ven. 20 nov.");
    expect(tiles.find((t) => t.attributes("href") === "/seance/renfo")!.text()).toContain("30 min");
  });

  test("catalogue : sans muscle au bundle, pas de bouton « Filtrer »", async () => {
    const w = await mountView({
      ...bundle,
      exos: bundle.exos.map((e) => ({ ...e, muscles: undefined })),
    });
    expect(w.find("[data-testid=body-button]").exists()).toBe(false);
  });

  test("catalogue : une partie du corps choisie dans la feuille, « Tout » la retire", async () => {
    const w = await mountView({
      ...bundle,
      exos: bundle.exos.map((e) =>
        e.slug === "pompe" ? { ...e, muscles: { principal: ["poitrine"], aide: [] } } : e,
      ),
    });
    const links = () => w.findAll("[data-testid=exo-link]").map((l) => l.text());
    const all = links().length;
    await w.get("[data-testid=body-button]").trigger("click");
    await flushPromises();
    await tap("[data-testid=body-haut]");
    expect(links()).toEqual(["Pompe"]);
    expect(w.get("[data-testid=body-label]").text()).toBe("Haut");
    expect(w.get("[data-testid=body-button]").attributes("aria-label")).toBe("Filtrer : Haut");
    await w.get("[data-testid=body-button]").trigger("click");
    await flushPromises();
    await tap("[data-testid=body-jambes]");
    expect(links()).toEqual([]);
    expect(w.get("[data-testid=hub-exos]").text()).toContain("Aucun exercice ici.");
    await w.get("[data-testid=body-button]").trigger("click");
    await flushPromises();
    await tap("[data-testid=body-tout]");
    expect(links()).toHaveLength(all);
  });
});

describe("retour d'une fiche", () => {
  const isOpen = (w: ReturnType<typeof mount>, sel: string) =>
    (w.get(sel).element as HTMLDetailsElement).open;
  const GROUP = "[data-testid=exo-group]";

  async function openGroup() {
    (await mountView()).unmount();
    const router = makeRouter(createMemoryHistory());
    await router.push("/exercices");
    const w = mount(RouterView, { global: { plugins: [router] }, attachTo: document.body });
    await flushPromises();
    expect(isOpen(w, GROUP)).toBe(false);
    const el = w.get(GROUP).element as HTMLDetailsElement;
    el.open = true;
    // `toggle` part dans une tâche à part, comme dans un navigateur.
    await new Promise((done) => setTimeout(done, 20));
    return { w, router, slug: w.get("[data-testid=exo-link]").attributes("href")! };
  }

  test("le groupe ouvert du catalogue le reste au retour d'un exercice", async () => {
    const { w, router, slug } = await openGroup();
    await router.push(slug);
    await flushPromises();
    await router.push("/exercices");
    await flushPromises();
    expect(isOpen(w, GROUP)).toBe(true);
    w.unmount();
  });

  test("passer par une autre page remet la page à zéro", async () => {
    const { w, router, slug } = await openGroup();
    await router.push(slug);
    await router.push("/parametres");
    await flushPromises();
    await router.push("/exercices");
    await flushPromises();
    expect(isOpen(w, GROUP)).toBe(false);
    w.unmount();
  });
});
