// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { DOMWrapper, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import ExerciceView from "./ExerciceView.vue";

const bundle: Bundle = {
  ...bundleFixture,
  exos: bundleFixture.exos.map((e) =>
    e.slug === "etirement"
      ? { ...e, doseNote: "30 s par côté", cues: [], zones: ["jambes", "dos"] }
      : e.slug === "pompe"
        ? {
            ...e,
            muscles: { principal: ["poitrine"], aide: ["epaules", "bras"] },
            joints: ["epaules", "coudes"],
            variants: ["Plus facile : au mur", "Plus dur : lent"],
            refs: [{ titre: "La pompe expliquée", url: "https://exemple.org/pompe" }],
          }
        : { ...e },
  ),
};

async function mountAt(slug: string, postures: string[] = []) {
  const db = makeDb(crypto.randomUUID());
  for (const path of postures)
    await db.postures.put({ path, bytes: new Uint8Array([1]), mime: "image/png" });
  appDeps.db = db;
  appDeps.today = () => "2026-11-23";
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push(`/exercice/${slug}`);
  await router.isReady();
  const w = mount(ExerciceView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  open = w;
  return { w, router, page: new DOMWrapper(document.body) };
}

let open: { unmount: () => void } | null = null;
afterEach(() => {
  open?.unmount();
  open = null;
});
const texts = (list: { text: () => string }[]) => list.map((x) => x.text());

describe("ExerciceView", () => {
  test("la même fiche que dans une séance, avec la dose de départ", async () => {
    const { page } = await mountAt("pompe");
    expect(page.get("[data-testid=hints] h2").text()).toBe("Pompe");
    expect(page.get("[data-testid=hints]").text()).toContain("Corps gainé");
    expect(page.get("[data-testid=exo-dose]").text()).toBe("Pour commencer2 × 5 rép.");
    expect(page.find("[data-testid=guide-session]").exists()).toBe(false);
    expect(page.find("[data-testid=guide-nav]").exists()).toBe(false);
  });

  test("« Fermer » ramène à Séances", async () => {
    const { page, router } = await mountAt("pompe");
    await page.get("[data-testid=hints-close]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seances"));
  });

  test("la note de dose l'emporte sur la dose", async () => {
    const { page } = await mountAt("etirement");
    expect(page.get("[data-testid=exo-dose]").text()).toContain("30 s par côté");
  });

  test("variantes dans « Vérifie » ou à part ; sans variantes, rien", async () => {
    const { page } = await mountAt("pompe");
    expect(texts(page.findAll("[data-testid=variants] p"))).toEqual([
      "Plus facile : au mur",
      "Plus dur : lent",
    ]);
    open?.unmount();
    const none = await mountAt("etirement");
    expect(none.page.find("[data-testid=variants]").exists()).toBe(false);
  });

  test("muscles, articulations et références repliés, après la dose", async () => {
    const { page } = await mountAt("pompe");
    const more = page.get("[data-testid=guide-more]");
    expect(more.attributes("open")).toBeUndefined();
    expect(more.findAll("[data-label]").map((l) => [l.text(), l.attributes("data-role")])).toEqual([
      ["épaules", "aide"],
      ["poitrine", "principal"],
      ["bras", "aide"],
    ]);
    expect(more.get("[data-testid=exo-joints] p").text()).toBe("épaules, coudes");
    expect(more.get("[data-testid=refs] a").text()).toBe("La pompe expliquée");
    expect(more.get("[data-testid=refs] a").attributes()).toMatchObject({
      href: "https://exemple.org/pompe",
      target: "_blank",
      rel: "noopener noreferrer",
    });
    const html = page.html();
    expect(html.indexOf("exo-dose")).toBeLessThan(html.indexOf("guide-more"));
  });

  test("le repli dit ce qu'il contient ; vide, il n'est pas là", async () => {
    const mur = await mountAt("chaise-murale");
    expect(mur.page.get("[data-testid=guide-more] summary").text()).toContain("atériel");
    expect(mur.page.get("[data-testid=exo-kit]").text()).toContain("mur");
    open?.unmount();
    const none = await mountAt("etirement");
    expect(none.page.find("[data-testid=exo-muscles]").exists()).toBe(false);
    expect(none.page.find("[data-testid=refs]").exists()).toBe(false);
  });

  test("slug inconnu : message, pas de fiche", async () => {
    const { w, page } = await mountAt("inconnu");
    expect(w.get("h1").text()).toBe("Exercice introuvable.");
    expect(page.find("[data-testid=hints]").exists()).toBe(false);
  });
});
