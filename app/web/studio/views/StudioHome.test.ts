// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";
import { strToU8, zipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import type { Bundle } from "../../../domain/bundle";
import type { Exercise } from "../../../domain/schema";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import { bundleFixture } from "../../../test/fixtures/bundle";
import { makeDb, type BundleRow } from "../../db";
import { appDeps } from "../../stores/app";
import type { PhoneTarget } from "../phone";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import { LEAVE_MESSAGE } from "../useNoteEditor";
import StudioHome from "./StudioHome.vue";

const api = vi.hoisted(() => ({
  compile: vi.fn(),
  getBundle: vi.fn(),
  saveNote: vi.fn(),
  getState: vi.fn(),
}));
vi.mock("../api", () => api);

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));
const PATH = "data/programmes/demo.md";
const TODAY = "2026-12-03"; // jeudi, semaine 1 du programme Démo (lundi 30 novembre)

const exo = (slug: string, name: string): Exercise => ({
  slug,
  name,
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [{ image: `${slug}.png`, label: "Départ" }],
  private: true,
  cues: [],
  notes: "",
});
const withNew = {
  ...studio,
  exercises: [
    ...studio.exercises,
    exo("planche-genoux", "Planche sur les genoux"),
    exo("quadrupedie", "Quadrupédie croisée"),
  ],
};
const step = (id: string, slug?: string) => ({ id, label: id, ...(slug ? { slug } : {}) });
const seanceProposition = {
  path: "data/propositions/2026-12-02-gainage.md",
  slug: "2026-12-02-gainage",
  text: "",
  body: "",
  errors: [],
  blocking: [],
  proposition: {
    kind: "seance",
    date: "2026-12-02",
    status: "open",
    summary: "Une séance de gainage pour débuter",
    slug: "gainage-debutant",
    sources: [],
    seance: {
      title: "Gainage débutant",
      phases: [
        { title: "Échauffement", steps: [step("marche")] },
        {
          title: "Corps",
          steps: [
            step("a", "planche-genoux"),
            step("b", "quadrupedie"),
            step("c", "planche"),
            step("d", "pont-fessier"),
          ],
        },
        { title: "Retour au calme", steps: [step("e")] },
      ],
    },
  },
};

type StateOver = Record<string, unknown>;
const stateOf = (over: StateOver = {}) => ({
  studio,
  errors: [],
  warnings: [],
  invalid: [],
  versions: { [PATH]: "v1" },
  comments: {},
  propositions: [],
  journal: [],
  bundle: null,
  root: "/tmp/studio",
  ...over,
});

const phone = ref<PhoneTarget>({ kind: "accueil" });
const refreshImportedAt = vi.fn();

const router = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:p(.*)*", component: { template: "<div />" } }],
  });

async function mountAt(over: StateOver = {}, today = TODAY) {
  vi.spyOn(studioClock, "today").mockReturnValue(today);
  useStudioStore().state = stateOf(over) as never;
  const w = mount(StudioHome, {
    attachTo: document.body,
    global: {
      plugins: [router()],
      provide: { studioPhoneTarget: phone, studioRefreshImportedAt: refreshImportedAt },
    },
  });
  await flushPromises();
  return w;
}

type W = Awaited<ReturnType<typeof mountAt>>;
const button = (w: W, label: string) => w.findAll("button").find((b) => b.text() === label);
const dayButton = (w: W, date: string) => w.find(`[data-testid="week-days"] [data-date="${date}"]`);

beforeEach(() => {
  setActivePinia(createPinia());
  phone.value = { kind: "accueil" };
  appDeps.db = makeDb(crypto.randomUUID());
  appDeps.today = () => TODAY;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  api.compile.mockReset();
  api.getBundle.mockReset();
  api.saveNote.mockReset();
  refreshImportedAt.mockReset();
  document.body.innerHTML = "";
});

describe("À relire", () => {
  test("texte, lien, une ligne par proposition ouverte avec nouveaux", async () => {
    const w = await mountAt({
      studio: withNew,
      propositions: [seanceProposition],
      errors: [
        "data/catalogue/quadrupedie.md : postures.0.image : data/catalogue/quadrupedie.png introuvable",
      ],
    });
    const s = w.find('[data-testid="relire"]');
    expect(s.text()).toContain(
      "Produit par le coach, rien n'entre au téléphone avant votre relecture",
    );
    const all = s.findAll("a").find((a) => a.text() === "Toutes les propositions")!;
    expect(all.attributes("href")).toBe("/studio/propositions");

    const row = s.find('[data-proposition="2026-12-02-gainage"]');
    expect(row.text()).toContain("Gainage débutant");
    expect(row.text()).toContain("Séance proposée · 2 décembre · 6 exercices, dont 2 nouveaux");
    expect(row.find("[data-mark]").text()).toBe("2 nouveaux");
    expect(row.attributes("href")).toBe("/studio/propositions/2026-12-02-gainage/seance");
    expect(row.text()).toContain("Relire");
  });

  test("une ligne par exercice nouveau : type, séance, marques, lien vers la fiche", async () => {
    const w = await mountAt({
      studio: withNew,
      propositions: [seanceProposition],
      errors: [
        "data/catalogue/quadrupedie.md : postures.0.image : data/catalogue/quadrupedie.png introuvable",
      ],
    });
    const planche = w.find('[data-exercise="planche-genoux"]');
    expect(planche.text()).toContain("Planche sur les genoux");
    expect(planche.text()).toContain("Renfo · dans Gainage débutant");
    expect(planche.text()).toContain("Nouveau");
    expect(planche.text()).not.toContain("Sans image");
    expect(planche.attributes("href")).toBe("/studio/exercices/planche-genoux");
    const quad = w.find('[data-exercise="quadrupedie"]');
    expect(quad.text()).toContain("Sans image");
    expect(quad.text()).toContain("Relire");
  });

  test("rien à relire : phrase calme", async () => {
    const w = await mountAt();
    expect(w.find('[data-testid="relire"]').text()).toContain("Rien à relire.");
  });
});

describe("Cette semaine", () => {
  test("programme, semaine N sur M, objectif ; sept jours, aujourd'hui ouvert", async () => {
    const w = await mountAt();
    expect(w.find('[data-testid="week-status"]').text()).toBe(
      "Démo · semaine 1 sur 4 · objectif : Régularité",
    );
    const days = w.findAll('[data-testid="week-days"] button');
    expect(days).toHaveLength(7);
    const today = dayButton(w, TODAY);
    expect(today.attributes("aria-pressed")).toBe("true");
    expect(today.attributes("aria-current")).toBe("date");
    expect(today.text()).toContain("Renfo démo");
    expect(today.text()).toContain("+ Pause bureau");
    expect(dayButton(w, "2026-12-01").text()).toContain("Rien de prévu");
    expect(dayButton(w, "2026-12-02").text()).toContain("Marche 30 min");
    expect(w.find('[data-testid="day-panel"]').text()).toContain("Jeudi 3 décembre");
    expect(phone.value).toEqual({ kind: "jour", date: TODAY });
  });

  test("minuit passé : le résumé passe à la semaine suivante sans remonter", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      const w = await mountAt({}, "2026-12-06");
      expect(w.find('[data-testid="week-status"]').text()).toContain("semaine 1 sur 4");
      vi.mocked(studioClock.today).mockReturnValue("2026-12-07");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      expect(w.find('[data-testid="week-status"]').text()).toContain("semaine 2 sur 4");
      // Le panneau ouvert d'office sur dimanche suit sur lundi.
      expect(dayButton(w, "2026-12-07").attributes("aria-pressed")).toBe("true");
      expect(w.find('[data-testid="day-panel"]').text()).toContain("Lundi 7 décembre");
      expect(phone.value).toEqual({ kind: "jour", date: "2026-12-07" });
    } finally {
      vi.useRealTimers();
    }
  });

  test("minuit passé : un jour ouvert à la main reste ouvert", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      const w = await mountAt({}, "2026-12-03");
      await dayButton(w, "2026-12-02").trigger("click");
      vi.mocked(studioClock.today).mockReturnValue("2026-12-04");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      expect(dayButton(w, "2026-12-02").attributes("aria-pressed")).toBe("true");
      expect(phone.value).toEqual({ kind: "jour", date: "2026-12-02" });
    } finally {
      vi.useRealTimers();
    }
  });

  test("minuit passé : un jour modifié n'est pas quitté", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      const w = await mountAt({}, "2026-12-03");
      const input = w.find('[data-testid="day-panel"] [data-field="note"]');
      await input.setValue("Doucement");
      await input.trigger("change");
      vi.mocked(studioClock.today).mockReturnValue("2026-12-04");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      expect(dayButton(w, "2026-12-03").attributes("aria-pressed")).toBe("true");
      expect(w.text()).toContain("Jour modifié");
    } finally {
      vi.useRealTimers();
    }
  });

  test("adresse tapée : l'état arrive après le montage, aujourd'hui s'ouvre quand même", async () => {
    vi.spyOn(studioClock, "today").mockReturnValue(TODAY);
    const w = mount(StudioHome, {
      attachTo: document.body,
      global: {
        plugins: [router()],
        provide: { studioPhoneTarget: phone, studioRefreshImportedAt: refreshImportedAt },
      },
    });
    await flushPromises();
    useStudioStore().state = stateOf() as never;
    await flushPromises();
    expect(dayButton(w, TODAY).attributes("aria-pressed")).toBe("true");
    expect(w.find('[data-testid="day-panel"]').text()).toContain("Jeudi 3 décembre");
  });

  test("clic sur un jour : panneau de ce jour, cible du téléphone suivie", async () => {
    const w = await mountAt();
    await dayButton(w, "2026-11-30").trigger("click");
    expect(dayButton(w, "2026-11-30").attributes("aria-pressed")).toBe("true");
    expect(dayButton(w, TODAY).attributes("aria-pressed")).toBe("false");
    expect(w.find('[data-testid="day-panel"]').text()).toContain("Lundi 30 novembre");
    expect(phone.value).toEqual({ kind: "jour", date: "2026-11-30" });
    await w.find('[data-action="close"]').trigger("click");
    expect(w.find('[data-testid="day-panel"]').exists()).toBe(false);
    expect(phone.value).toEqual({ kind: "accueil" });
  });

  test("aucun programme : lien de création", async () => {
    const w = await mountAt({ studio: { ...studio, programmes: [] } });
    expect(w.text()).toContain("Aucun programme.");
  });
});

describe("Panneau du jour, enregistrer", () => {
  async function editNote(w: W, note: string) {
    const input = w.find('[data-testid="day-panel"] [data-field="note"]');
    await input.setValue(note);
    await input.trigger("change");
  }

  test("barre du jour compacte : Annuler discret, pas de retour à la ligne", async () => {
    const w = await mountAt();
    await editNote(w, "Doucement");
    const cancel = button(w, "Annuler")!;
    expect(cancel.classes()).not.toContain("bg-secondary");
    expect(cancel.element.closest(".sticky")!.classList.contains("flex-wrap")).toBe(false);
  });

  test("note changée : « Jour modifié », Enregistrer plein, Préparer en contour", async () => {
    const w = await mountAt();
    expect(w.text()).not.toContain("Jour modifié");
    expect(button(w, "Préparer pour le téléphone")!.classes()).toContain("bg-primary");
    await editNote(w, "Doucement");
    expect(w.text()).toContain("Jour modifié");
    expect(button(w, "Annuler")).toBeDefined();
    expect(button(w, "Enregistrer")!.classes()).toContain("bg-primary");
    expect(button(w, "Préparer pour le téléphone")!.classes()).not.toContain("bg-primary");
    // Revenir à la note enregistrée efface la modification.
    await editNote(w, "");
    expect(w.text()).not.toContain("Jour modifié");
  });

  test("Annuler : retour à la note enregistrée", async () => {
    const w = await mountAt();
    await editNote(w, "Doucement");
    await button(w, "Annuler")!.trigger("click");
    expect(w.text()).not.toContain("Jour modifié");
    const input = w.find('[data-testid="day-panel"] [data-field="note"]');
    expect((input.element as HTMLInputElement).value).toBe("");
  });

  test("Enregistrer : saveNote du programme, base = version", async () => {
    api.saveNote.mockResolvedValue({ ok: true, data: stateOf({ versions: { [PATH]: "v2" } }) });
    const w = await mountAt();
    await editNote(w, "Doucement");
    await button(w, "Enregistrer")!.trigger("click");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledTimes(1);
    const req = api.saveNote.mock.calls[0]![0];
    expect(req).toMatchObject({ kind: "programme", slug: "demo", base: "v1" });
    expect(req.data.blocks[0].days.jeu.note).toBe("Doucement");
  });

  test("Enregistrer refusé : message, modifications gardées", async () => {
    api.saveNote.mockResolvedValue({ ok: false, status: 400, error: "refusé : note invalide" });
    const w = await mountAt();
    await editNote(w, "Doucement");
    await button(w, "Enregistrer")!.trigger("click");
    await flushPromises();
    expect(w.text()).toContain("refusé : note invalide");
    expect(w.text()).toContain("Jour modifié");
  });

  test("jour modifié puis autre jour ou « Fermer le jour » : confirmation ; refus = rien ne change", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const w = await mountAt();
    await editNote(w, "Doucement");

    await dayButton(w, "2026-11-30").trigger("click");
    expect(confirm).toHaveBeenLastCalledWith(LEAVE_MESSAGE);
    expect(w.find('[data-testid="day-panel"]').text()).toContain("Jeudi 3 décembre");
    expect(w.text()).toContain("Jour modifié");
    const input = w.find('[data-testid="day-panel"] [data-field="note"]');
    expect((input.element as HTMLInputElement).value).toBe("Doucement");

    await w.find('[data-action="close"]').trigger("click");
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(w.find('[data-testid="day-panel"]').exists()).toBe(true);
    expect(w.text()).toContain("Jour modifié");

    confirm.mockReturnValue(true);
    await dayButton(w, "2026-11-30").trigger("click");
    expect(w.find('[data-testid="day-panel"]').text()).toContain("Lundi 30 novembre");
    expect(w.text()).not.toContain("Jour modifié");
  });

  test("jour non modifié : aucun confirm", async () => {
    const confirm = vi.spyOn(window, "confirm");
    const w = await mountAt();
    await dayButton(w, "2026-11-30").trigger("click");
    await w.find('[data-action="close"]').trigger("click");
    expect(confirm).not.toHaveBeenCalled();
  });

  test("quitter la page avec un jour modifié : confirmation", async () => {
    vi.spyOn(studioClock, "today").mockReturnValue(TODAY);
    useStudioStore().state = stateOf() as never;
    const r = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/studio", component: StudioHome },
        { path: "/studio/seances", component: { template: "<div />" } },
      ],
    });
    await r.push("/studio");
    await r.isReady();
    const Root = defineComponent({ render: () => h(RouterView) });
    const w = mount(Root, {
      global: {
        plugins: [r],
        provide: { studioPhoneTarget: phone, studioRefreshImportedAt: refreshImportedAt },
      },
    });
    await flushPromises();
    const input = w.find('[data-testid="day-panel"] [data-field="note"]');
    await input.setValue("Doucement");
    await input.trigger("change");
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await r.push("/studio/seances");
    expect(confirm).toHaveBeenCalledWith(LEAVE_MESSAGE);
    expect(r.currentRoute.value.path).toBe("/studio");
  });
});

describe("Téléphone", () => {
  test("notes modifiées depuis le dernier bundle, liste, aucune erreur", async () => {
    const w = await mountAt({
      bundle: {
        builtAt: "2026-12-01T20:40:00.000Z",
        changed: [
          {
            kind: "seance",
            slug: "renfo-demo",
            path: "data/seances/renfo-demo.md",
            change: "modified",
          },
          { kind: "programme", slug: "demo", path: PATH, change: "modified" },
          { kind: "exercise", slug: "planche", path: "catalogue/planche.md", change: "modified" },
          { kind: "exercise", slug: "planche", path: "catalogue/planche.png", change: "modified" },
        ],
      },
    });
    const t = w.find('[data-testid="phone"]');
    expect(t.text()).toContain("Le téléphone ne voit rien avant le prochain bundle");
    expect(t.text()).toMatch(/3 éléments modifiés depuis le dernier bundle, le \d+(er)? décembre/);
    const items = t.findAll('[data-testid="changed"] li').map((li) => li.text());
    expect(items).toEqual(["Séance Renfo démo", "Programme Démo", "Exercice Planche"]);
    expect(t.text()).toContain("Aucune erreur dans les notes.");
    expect(t.text()).toContain("Puis envoyer par USB ou wifi");
  });

  test("aucun bundle ; erreurs des notes", async () => {
    const w = await mountAt({ errors: ["data/seances/x.md : titre manquant"] });
    const t = w.find('[data-testid="phone"]');
    expect(t.text()).toContain("Aucun bundle préparé");
    expect(t.text()).toContain("data/seances/x.md : titre manquant");
    expect(t.text()).not.toContain("Aucune erreur dans les notes.");
  });

  test("Préparer pour le téléphone appelle compile ; erreurs de compilation listées", async () => {
    api.compile.mockResolvedValue({
      ok: false,
      status: 400,
      error: "x",
      errors: ["erreur A", "erreur B"],
    });
    const w = await mountAt();
    await button(w, "Préparer pour le téléphone")!.trigger("click");
    await flushPromises();
    expect(api.compile).toHaveBeenCalledTimes(1);
    expect(w.text()).toContain("erreur A");
    expect(button(w, "Charger dans l'appli de cet ordinateur")).toBeUndefined();
  });

  test("compilation qui lève : message clair, bouton rendu", async () => {
    api.compile.mockRejectedValue(new Error("serveur arrêté"));
    const w = await mountAt();
    await button(w, "Préparer pour le téléphone")!.trigger("click");
    await flushPromises();
    expect(w.text()).toContain("Préparation impossible : serveur arrêté");
    expect(button(w, "Préparer pour le téléphone")!.attributes("disabled")).toBeUndefined();
  });
});

describe("Charger dans l'appli de cet ordinateur", () => {
  const json = (v: unknown) => strToU8(JSON.stringify(v));
  const withPosture: Bundle = {
    ...bundleFixture,
    exos: bundleFixture.exos.map((e) =>
      e.slug === "pompe" ? { ...e, postures: [{ image: "postures/pompe.png", label: "D" }] } : e,
    ),
  };
  const zip = () =>
    zipSync({
      "manifest.json": json(withPosture.manifest),
      "exos.json": json(withPosture.exos),
      "seances.json": json(withPosture.seances),
      "programme.json": json(withPosture.programme),
      "conseils.json": json(withPosture.conseils),
      "postures/pompe.png": new Uint8Array([137, 80, 78, 71]),
    });
  const previous: BundleRow = {
    id: "current",
    bundle: bundleFixture,
    importedAt: "2026-11-01T08:00:00.000Z",
  };

  async function compiled() {
    api.compile.mockResolvedValue({
      ok: true,
      data: { path: "data/build/bundle.zip", bytes: 2048 },
    });
    api.getState.mockResolvedValue({ ok: true, data: stateOf() });
    const w = await mountAt();
    await button(w, "Préparer pour le téléphone")!.trigger("click");
    await flushPromises();
    return w;
  }

  test("absent avant une compilation, en contour après", async () => {
    const w = await mountAt();
    expect(button(w, "Charger dans l'appli de cet ordinateur")).toBeUndefined();
    const c = await compiled();
    const load = button(c, "Charger dans l'appli de cet ordinateur")!;
    expect(load.classes()).not.toContain("bg-primary");
  });

  test("succès : bundle importé, date affichée, en-tête rafraîchi", async () => {
    api.getBundle.mockResolvedValue({ ok: true, data: new Blob([zip()]) });
    const w = await compiled();
    await button(w, "Charger dans l'appli de cet ordinateur")!.trigger("click");
    // IndexedDB (fake-indexeddb) répond en tâches, pas en microtâches : on attend la fin.
    await vi.waitFor(() => expect(refreshImportedAt).toHaveBeenCalled());
    const row = await appDeps.db.bundle.get("current");
    expect(row?.bundle.manifest).toEqual(withPosture.manifest);
    expect(w.text()).toMatch(/montre le bundle chargé le \d{2}\/\d{2}\/\d{4}/);
    expect(refreshImportedAt).toHaveBeenCalled();
  });

  test("bundle absent (404) : message, rien d'écrasé", async () => {
    await appDeps.db.bundle.put(previous);
    api.getBundle.mockResolvedValue({
      ok: false,
      status: 404,
      error: "aucun bundle : Préparer pour le téléphone",
    });
    const w = await compiled();
    await button(w, "Charger dans l'appli de cet ordinateur")!.trigger("click");
    await flushPromises();
    expect(w.text()).toContain("aucun bundle : Préparer pour le téléphone");
    expect(await appDeps.db.bundle.get("current")).toEqual(previous);
    expect(refreshImportedAt).not.toHaveBeenCalled();
  });

  test("bundle invalide : message, rien d'écrasé", async () => {
    await appDeps.db.bundle.put(previous);
    api.getBundle.mockResolvedValue({ ok: true, data: new Blob(["pas un zip"]) });
    const w = await compiled();
    await button(w, "Charger dans l'appli de cet ordinateur")!.trigger("click");
    await vi.waitFor(() => expect(w.find('[data-testid="load-result"]').exists()).toBe(true));
    expect(w.find('[data-testid="load-result"]').attributes("role")).toBe("alert");
    expect(await appDeps.db.bundle.get("current")).toEqual(previous);
    expect(refreshImportedAt).not.toHaveBeenCalled();
  });

  test("import qui lève : message clair, rien d'écrasé", async () => {
    await appDeps.db.bundle.put(previous);
    api.getBundle.mockRejectedValue(new Error("réseau coupé"));
    const w = await compiled();
    await button(w, "Charger dans l'appli de cet ordinateur")!.trigger("click");
    await vi.waitFor(() => expect(w.find('[data-testid="load-result"]').exists()).toBe(true));
    expect(w.find('[data-testid="load-result"]').attributes("role")).toBe("alert");
    expect(w.text()).toContain("Chargement impossible : réseau coupé");
    expect(await appDeps.db.bundle.get("current")).toEqual(previous);
    expect(
      button(w, "Charger dans l'appli de cet ordinateur")!.attributes("disabled"),
    ).toBeUndefined();
  });

  test("hors dev : jamais rendu", async () => {
    vi.stubEnv("DEV", false);
    const w = await compiled();
    expect(button(w, "Charger dans l'appli de cet ordinateur")).toBeUndefined();
  });
});
