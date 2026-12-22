// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, test, vi } from "vitest";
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
  const w = mount(ExerciceView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

describe("ExerciceView", () => {
  test("nom, type et zones, repères, dose de départ ; retour vers « Séances »", async () => {
    const w = await mountAt("pompe");
    expect(w.get("h1").text()).toBe("Pompe");
    expect(w.findAll("[data-testid=exo-chips] li").map((c) => c.text())).toEqual([
      "Renfo",
      "haut du corps",
    ]);
    expect(w.get("[data-testid=cues] h2").text()).toBe("Comment faire");
    expect(w.get("[data-testid=exo-dose]").text()).toContain("Pour commencer");
    expect(w.get("[data-testid=cues]").text()).toContain("Corps gainé");
    expect(w.get("[data-testid=exo-dose]").text()).toContain("2 × 5 rép.");
    expect(w.get("[data-testid=back]").text()).toBe("Séances");
    expect(w.get("[data-testid=back]").attributes("href")).toBe("/exercices");
  });

  test("références web, hors de l'appli ; sans référence, pas de titre", async () => {
    const a = (await mountAt("pompe")).get("[data-testid=refs] a");
    expect(a.text()).toBe("La pompe expliquée");
    expect(a.attributes()).toMatchObject({
      href: "https://exemple.org/pompe",
      target: "_blank",
      rel: "noopener noreferrer",
    });
    expect((await mountAt("etirement")).find("[data-testid=refs]").exists()).toBe(false);
  });

  test("variantes après les consignes ; sans variantes, pas de titre", async () => {
    const w = await mountAt("pompe");
    expect(w.get("[data-testid=variants] h2").text()).toBe("Variantes");
    expect(w.findAll("[data-testid=variants] li").map((x) => x.text())).toEqual([
      "Plus facile : au mur",
      "Plus dur : lent",
    ]);
    expect(w.html().indexOf('data-testid="cues"')).toBeLessThan(
      w.html().indexOf('data-testid="variants"'),
    );
    const none = await mountAt("etirement");
    expect(none.find("[data-testid=variants]").exists()).toBe(false);
  });

  test("lecture seule : aucun bouton, aucun champ", async () => {
    const w = await mountAt("pompe");
    expect(w.findAll("button, input, textarea, select").length).toBe(0);
  });

  test("la note de dose l'emporte ; sans repère, pas de section ; matériel et lieu", async () => {
    const w = await mountAt("etirement");
    expect(w.get("[data-testid=exo-dose]").text()).toContain("30 s par côté");
    expect(w.find("[data-testid=cues]").exists()).toBe(false);
    const mur = await mountAt("chaise-murale");
    expect(mur.get("[data-testid=exo-kit]").text()).toContain("mur");
  });

  test("silhouette des muscles avant la liste ; articulations en pastilles, sans texte en double", async () => {
    const w = await mountAt("pompe");
    expect(w.findAll("[data-label]").map((l) => [l.text(), l.attributes("data-role")])).toEqual([
      ["épaules", "aide"],
      ["poitrine", "principal"],
      ["bras", "aide"],
    ]);
    expect(w.get("[data-testid=exo-muscles]").text()).not.toContain("En aide");
    expect(w.findAll("[data-joint]").map((j) => j.text())).toEqual(["épaules", "coudes"]);
    const html = w.html();
    expect(html.indexOf("exo-dose")).toBeLessThan(html.indexOf("exo-muscles"));
    const sans = await mountAt("etirement");
    expect(sans.find("[data-testid=exo-muscles]").exists()).toBe(false);
    expect(sans.find("[data-testid=exo-joints]").exists()).toBe(false);
  });

  test("images ensemble : la première en grand, les autres à côté", async () => {
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:posture", revokeObjectURL: () => {} }),
    );
    const pompe = bundle.exos.find((e) => e.slug === "pompe")!;
    const images = ["postures/a.png", "postures/b.png", "postures/c.png"];
    pompe.postures = images.map((image, i) => ({ image, label: `Position ${i + 1}` }));
    const w = await mountAt("pompe", images);
    await vi.waitFor(() => expect(w.findAll("[data-testid=posture]")).toHaveLength(3));
    const figs = w.findAll("[data-testid=posture]");
    expect(figs[0]!.classes()).toContain("row-span-2");
    expect(figs[1]!.classes()).not.toContain("row-span-2");
    pompe.postures = [];
  });

  test("slug inconnu : message, pas de fiche", async () => {
    const w = await mountAt("inconnu");
    expect(w.get("h1").text()).toBe("Exercice introuvable.");
    expect(w.find("[data-testid=exo-dose]").exists()).toBe(false);
  });

  test("posture sur la plaque papier : lisible en sombre comme en clair", async () => {
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:posture", revokeObjectURL: () => {} }),
    );
    const image = "postures/pompe.png";
    const pompe = bundle.exos.find((e) => e.slug === "pompe")!;
    pompe.postures = [{ image, label: "Position basse" }];
    const w = await mountAt("pompe", [image]);
    await vi.waitFor(() => expect(w.find("[data-testid=posture] img").exists()).toBe(true));
    expect(w.get("[data-testid=posture] img").element.parentElement?.classList).toContain("plate");
    pompe.postures = [];
  });
});
