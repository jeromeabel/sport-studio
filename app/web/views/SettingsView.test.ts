// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SettingsView from "./SettingsView.vue";

async function mountView() {
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => "2026-11-10";
  setActivePinia(createPinia());
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/parametres");
  await router.isReady();
  const w = mount(SettingsView, { global: { plugins: [router] } });
  await flushPromises();
  return w;
}

beforeEach(() => localStorage.clear());

describe("SettingsView", () => {
  test("un seul écran : quatre groupes, version en tête ; sans séances, « Importer » est le seul bouton plein", async () => {
    const w = await mountView();
    expect(w.findAll("h2").map((h) => h.text())).toEqual([
      "Téléphone",
      "Séance",
      "Affichage",
      "Impression",
    ]);
    expect(w.findAll("h2").every((h) => h.classes().includes("section-label"))).toBe(true);
    expect(w.get("[data-testid=version]").text()).toMatch(/^Version \S+/);
    expect(w.findAll("[data-size=primary-action]")).toHaveLength(1);
    expect(w.text().indexOf("Version")).toBeLessThan(w.text().indexOf("Téléphone"));
    expect(w.find("input[type=checkbox]").exists()).toBe(false);
  });

  test("Téléphone : importer et exporter sur place, sans autre page", async () => {
    const w = await mountView();
    const phone = w.get("[data-testid=group-phone]");
    expect(phone.findAll("a")).toHaveLength(0);
    expect(phone.get("[data-testid=import]").text()).toBe("Importer les séances");
    expect(phone.get("[data-testid=export]").text()).toContain("Exporter le journal");
  });

  test("Impression : trois liens directs vers les vues d'impression", async () => {
    const w = await mountView();
    const links = w.get("[data-testid=print-links]").findAll("a");
    expect(links.map((a) => a.text())).toEqual([
      "Fiches séance",
      "Calendrier du mois",
      "Fiche du jour",
    ]);
    expect(links.map((a) => a.attributes("href"))).toEqual([
      "/imprimer/seances",
      "/imprimer/mois",
      "/imprimer/jour",
    ]);
  });

  test("conseils : quatre bascules, sources grisées quand Conseils est coupé", async () => {
    const w = await mountView();
    const box = (id: string) => w.get(`[data-testid=conseil-${id}]`);
    expect(["all", "moi", "soignant", "coach"].map((id) => box(id).attributes("role"))).toEqual([
      "switch",
      "switch",
      "switch",
      "switch",
    ]);
    expect(box("all").attributes("aria-checked")).toBe("true");
    expect(box("moi").attributes("disabled")).toBeUndefined();
    await box("all").trigger("click");
    await flushPromises();
    expect(box("all").attributes("aria-checked")).toBe("false");
    for (const id of ["moi", "soignant", "coach"]) {
      expect(box(id).attributes("disabled")).toBeDefined();
    }
    expect(JSON.parse(localStorage.getItem("conseils")!).all).toBe(false);
  });

  test("Thème : segmenté, choisir Sombre écrit localStorage.theme", async () => {
    const w = await mountView();
    expect(w.findAll("[data-testid=theme-pref] [data-testid^=seg-]").map((b) => b.text())).toEqual([
      "Système",
      "Sombre",
      "Clair",
    ]);
    await w.get("[data-testid=seg-dark]").trigger("click");
    await flushPromises();
    expect(JSON.parse(localStorage.getItem("theme")!)).toEqual({ mode: "dark" });
    expect(w.get("[data-testid=seg-dark]").attributes("aria-pressed")).toBe("true");
    expect(w.get("[data-testid=seg-system]").attributes("aria-pressed")).toBe("false");
  });

  test("son et vibration : deux bascules de 48 px au moins, l'état écrit en texte", async () => {
    const w = await mountView();
    for (const id of ["sound", "vibration"]) {
      const b = w.get(`[data-testid=${id}]`);
      expect(b.attributes("role")).toBe("switch");
      expect(b.attributes("aria-checked")).toBe("true");
      expect(b.classes()).toContain("min-h-14");
      expect(b.text()).toContain("Oui");
    }
    await w.get("[data-testid=sound]").trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=sound]").attributes("aria-checked")).toBe("false");
    expect(w.get("[data-testid=sound]").text()).toContain("Non");
  });

  test("« Sonorité » : Bois par défaut, Cloche l'écrit ; cachée quand le son est coupé", async () => {
    const w = await mountView();
    const pref = w.get("[data-testid=sound-family]");
    expect(pref.findAll("button").map((b) => b.text())).toEqual(["Bois", "Cloche", "Doux"]);
    expect(pref.get("[data-testid=seg-bois]").attributes("aria-pressed")).toBe("true");
    await pref.get("[data-testid=seg-cloche]").trigger("click");
    await flushPromises();
    expect(localStorage.getItem("sonorite")).toBe("cloche");
    await w.get("[data-testid=sound]").trigger("click");
    await flushPromises();
    expect(w.find("[data-testid=sound-family]").exists()).toBe(false);
  });

  test("« Ajuster les doses sur le téléphone » : coupé par défaut, basculer l'écrit", async () => {
    const w = await mountView();
    const box = w.get("[data-testid=adjust-pref]");
    expect(box.attributes("aria-checked")).toBe("false");
    expect(box.text()).toContain("Ajuster les doses sur le téléphone");
    await box.trigger("click");
    await flushPromises();
    expect(localStorage.getItem("ajuster-doses")).toBe("true");
  });

  test("« Bouton Imprimer sur chaque jour » : coupé par défaut, basculer l'écrit", async () => {
    const w = await mountView();
    const box = w.get("[data-testid=print-day-pref]");
    expect(box.attributes("aria-checked")).toBe("false");
    await box.trigger("click");
    await flushPromises();
    expect(localStorage.getItem("imprimer-jour")).toBe("true");
  });

  test("« Montrer la semaine » : coché par défaut, basculer l'écrit", async () => {
    const w = await mountView();
    const box = w.get("[data-testid=pref-show-week]");
    expect(box.attributes("aria-checked")).toBe("true");
    expect(box.text()).toContain("Sur l'accueil");
    await box.trigger("click");
    await flushPromises();
    expect(localStorage.getItem("accueil-semaine")).toBe("false");
  });

  test("Séance en tours : liste par défaut, grande image au choix, gardée", async () => {
    const w = await mountView();
    const row = w.get("[data-testid=rounds-view]");
    expect(row.get("[data-testid=seg-liste]").attributes("aria-pressed")).toBe("true");
    await row.get("[data-testid=seg-image]").trigger("click");
    expect(row.get("[data-testid=seg-image]").attributes("aria-pressed")).toBe("true");
    expect(localStorage.getItem("affichage-tours")).toBe("image");
  });
});

describe("Voix et rappel (lot 24)", () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubVoices = (voices: unknown[]) => {
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { getVoices: () => voices, speak, cancel: vi.fn() });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );
    return speak;
  };

  test("sans voix française locale : pas de bascule, une phrase dit pourquoi", async () => {
    stubVoices([{ lang: "fr-FR", localService: false }]);
    const w = await mountView();
    expect(w.find("[data-testid=voice]").exists()).toBe(false);
    expect(w.get("[data-testid=voice-absent]").text()).toContain("Pas de voix française");
  });

  test("Voix : coupée par défaut ; allumée, « Essayer la voix » parle", async () => {
    const speak = stubVoices([{ lang: "fr_FR", localService: true }]);
    const w = await mountView();
    expect(w.get("[data-testid=voice]").attributes("aria-checked")).toBe("false");
    expect(w.find("[data-testid=voice-try]").exists()).toBe(false);
    await w.get("[data-testid=voice]").trigger("click");
    await w.get("[data-testid=voice-try]").trigger("click");
    expect(speak).toHaveBeenCalledOnce();
    expect(w.get("[data-testid=voice-help]").text()).toContain("mode avion");
  });

  test("Rappel : un jour et une heure, puis un fichier .ics téléchargé", async () => {
    const files: File[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, {
        createObjectURL: (f: File) => (files.push(f), "blob:x"),
        revokeObjectURL: () => undefined,
      }),
    );
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const w = await mountView();
    const add = w.get("[data-testid=reminder-add]");
    expect(add.attributes("disabled")).toBeDefined();
    await w.get("[data-testid=reminder-jeu]").trigger("click");
    await w.get("[data-testid=reminder-time]").setValue("07:15");
    await add.trigger("click");
    await flushPromises();
    expect(files[0]!.name).toBe("rappel-seance.ics");
    const text = await new Promise((done) => {
      const r = new FileReader();
      r.onload = () => done(r.result);
      r.readAsText(files[0]!);
    });
    expect(text).toContain("DTSTART:20261112T071500");
    expect(w.get("[data-testid=reminder]").text()).toContain("dans Téléchargements");
    clicked.mockRestore();
  });
});
