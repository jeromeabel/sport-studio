// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import { previewExercise, previewSeance } from "../preview";
import PhonePreview from "./PhonePreview.vue";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));
const renfo = studio.seances.find((s) => s.slug === "renfo-demo")!;
const seance = previewSeance(studio, renfo, "2026-12-15");
const target = { kind: "seance", slug: "renfo-demo" } as const;
const make = (props: Record<string, unknown>) =>
  mount(PhonePreview, { props: { target, ...props }, global: { plugins: [createPinia()] } });
const btn = (w: ReturnType<typeof make>, text: string) =>
  w.findAll("button").find((b) => b.text() === text)!;

afterEach(() => vi.restoreAllMocks());

describe("PhonePreview", () => {
  test("exercice : variantes sous leur titre ; pas de titre sans variantes", () => {
    const e = studio.exercises[0]!;
    const notes = "Variantes et repères :\n\n- Plus facile : au mur\n";
    const w = make({ exercise: previewExercise(studio, { ...e, notes }) });
    expect(w.text()).toContain("Variantes");
    expect(w.get("[data-testid=phone-variants]").text()).toBe("Plus facile : au mur");
    const none = make({ exercise: previewExercise(studio, { ...e, notes: "" }) });
    expect(none.text()).not.toContain("Variantes");
  });

  test("titre, largeurs 360 / 412", async () => {
    const w = make({ seance });
    expect(w.text()).toContain("Aperçu téléphone");
    expect(btn(w, "360").attributes("aria-pressed")).toBe("true");
    expect(w.get("[data-largeur]").attributes("data-largeur")).toBe("360");
    await btn(w, "412").trigger("click");
    expect(btn(w, "412").attributes("aria-pressed")).toBe("true");
    expect(btn(w, "360").attributes("aria-pressed")).toBe("false");
    expect(w.get("[data-largeur]").attributes("data-largeur")).toBe("412");
  });

  test("bascule Liste / Étape seulement avec une séance", () => {
    expect(
      make({ seance })
        .findAll("button")
        .map((b) => b.text()),
    ).toContain("Étape");
    const ex = make({ exercise: previewExercise(studio, studio.exercises[0]!) });
    expect(ex.findAll("button").map((b) => b.text())).not.toContain("Liste");
  });

  test("liste : Commencer sans bouton plein, Prudence, clic émet step", async () => {
    const w = make({ seance });
    const commencer = btn(w, "Commencer");
    expect(commencer.classes()).not.toContain("bg-primary");
    expect(commencer.classes().join(" ")).toContain("!border-accent");
    expect(w.text()).toContain("Prudence");
    const rows = w.findAll('[data-testid="phone-step"]');
    await rows[1]!.trigger("click");
    expect(w.emitted("step")![0]).toEqual([seance.phases[1]!.steps[0]!.id]);
  });

  test("liste : posture de chaque étape ; image absente du disque → pas d'<img>", () => {
    const rows = make({ seance }).findAll('[data-testid="phone-step"]');
    const planche = rows.find((r) => r.text().includes("Planche"))!;
    expect(planche.find("img").attributes("src")).toContain("planche.png");
    const missing = ["catalogue/planche.md : postures.0.image : catalogue/planche.png introuvable"];
    const sans = make({ seance: previewSeance(studio, renfo, "2026-12-15", missing) })
      .findAll('[data-testid="phone-step"]')
      .find((r) => r.text().includes("Planche"))!;
    expect(sans.find("img").exists()).toBe(false);
  });

  test("étapes en pause : une ligne sous la liste, rien sans pause", async () => {
    expect(make({ seance }).find('[data-testid="paused-note"]').exists()).toBe(false);
    const one = make({ seance: { ...seance, paused: 1 } });
    expect(one.get('[data-testid="paused-note"]').text()).toBe(
      "1 étape en pause, masquée au téléphone",
    );
    const two = make({ seance: { ...seance, paused: 2 } });
    expect(two.get('[data-testid="paused-note"]').text()).toBe(
      "2 étapes en pause, masquées au téléphone",
    );
    await btn(two, "Étape").trigger("click");
    expect(two.find('[data-testid="paused-note"]').exists()).toBe(false);
  });

  test("pied : semaine ou base, lien Ouvrir dans l'appli", () => {
    const w = make({ seance });
    expect(w.text()).toContain("Thème du studio · données de la semaine 3");
    expect(w.get("a").text()).toBe("Ouvrir dans l'appli");
    expect(w.get("a").attributes("href")).toContain("#");
    const base = make({ seance: { ...seance, week: null } });
    expect(base.text()).toContain("Thème du studio · données de base");
  });

  test("étape : minuteur figé, rien ne tourne", async () => {
    const timer = vi.spyOn(globalThis, "setInterval");
    const w = make({ seance });
    await btn(w, "Étape").trigger("click");
    expect(w.text()).toContain("2/5 · Planche");
    expect(w.text()).toContain("Série 1/2");
    expect(w.text()).toContain("Passer");
    expect(w.text()).toContain("Pause");
    // Lot 14d : comme le lecteur, grands chiffres (jamais sous 6rem), plus d'anneau.
    expect(w.find('[data-testid="ring"]').exists()).toBe(false);
    expect(w.get('[data-testid="phone-clock"]').classes()).toContain("text-[6rem]");
    expect(timer).not.toHaveBeenCalled();
  });

  test("exercice : fiche et conseil", () => {
    const planche = studio.exercises.find((e) => e.slug === "planche")!;
    const w = make({
      exercise: previewExercise(studio, planche),
      target: { kind: "exercice", slug: "planche" },
    });
    expect(w.text()).toContain("Planche");
    expect(w.text()).toContain("Garder le souffle calme");
    expect(w.find("img").attributes("src")).toContain("planche.png");
    const c = make({ conseil: "Rester régulier" });
    expect(c.text()).toContain("Rester régulier");
  });
});
