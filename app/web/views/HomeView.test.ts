// @vitest-environment jsdom
import { declaredSeanceEntry } from "../../domain/gestures";
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { imprevuId, type JournalEntry } from "../../domain/journal";
import { releveEntry, type Repere } from "../../domain/reperes";
import type { PlayerState } from "../../domain/player";
import type { DayPlan } from "../../domain/schema";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import HomeView from "./HomeView.vue";

type Days = Partial<Record<"lun" | "mar" | "mer" | "jeu" | "ven" | "sam" | "dim", DayPlan>>;

/** Séance vidée de ses étapes : rien à lancer, la rangée garde son « Fait » d'un tap (lot 14b). */
function sansEtapes(b: Bundle, ...slugs: string[]): Bundle {
  return {
    ...b,
    seances: b.seances.map((s) =>
      slugs.includes(s.slug) ? { ...s, phases: s.phases.map((p) => ({ ...p, steps: [] })) } : s,
    ),
  };
}

/** Fixture + séance secondaire « Kit » + jours choisis par le test. Pause : « Bureau » (fixture). */
function bundleWith(days?: Days): Bundle {
  const schedule = programmeFixture.schedule.map((w) => ({ ...w, days: days ?? w.days }));
  return {
    ...bundleFixture,
    seances: [
      ...bundleFixture.seances,
      {
        slug: "kit",
        title: "Kit",
        phases: [
          { title: "Corps", steps: [{ id: "t", slug: "elastique-tirage", label: "Tirage" }] },
        ],
      },
    ],
    programme: { ...programmeFixture, schedule },
  };
}

const state = (stepIndex: number, startedAt: number): PlayerState => ({
  stepIndex,
  segmentIndex: 0,
  timer: null,
  setsDone: [],
  skipped: [],
  finished: false,
  startedAt,
  pausedAt: null,
  pausedMs: 0,
  endedAt: null,
});

async function mountHome(o: {
  today: string;
  bundle?: Bundle | null;
  journal?: JournalEntry[];
  session?: { seance?: string; stepIndex: number; startedAt: number; finished?: boolean };
}) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.checkMs = 0;
  appDeps.today = () => o.today;
  if (o.bundle !== null) {
    await db.bundle.put({
      id: "current",
      bundle: o.bundle ?? bundleWith(),
      importedAt: "2026-11-01T08:00:00.000Z",
    });
  }
  if (o.journal) await db.journal.bulkPut(o.journal);
  if (o.session) {
    const b = o.bundle ?? bundleWith();
    const seance = o.session.seance ?? "mixte";
    const { buildPlan } = await import("../../domain/player");
    const plan = buildPlan({ bundle: b, seance, day: "mar", week: 1, adjustments: [] });
    await db.session.put({
      id: "current",
      seance,
      date: o.today,
      week: 1,
      plan,
      state: {
        ...state(o.session.stepIndex, o.session.startedAt),
        finished: o.session.finished ?? false,
      },
      lastSeenAt: o.session.startedAt,
    });
  }
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createMemoryHistory());
  await router.push("/");
  await router.isReady();
  const w = mount(HomeView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, store, router, db };
}

const buttons = (w: VueWrapper, label: string) =>
  w.findAll("button, a").filter((b) => b.text().replace(/\s+/g, " ").trim() === label);
const tap = async (w: VueWrapper, label: string) => {
  const b = buttons(w, label)[0];
  if (!b) throw new Error(`bouton absent : ${label}`);
  await b.trigger("click");
  await flushPromises();
};
const full = (w: VueWrapper) => w.findAll('[data-variant="default"]');
const card = (w: VueWrapper) => w.get("[data-testid=day-card]");
/** Feuilles (portail dans `body`). */
const sheet = (id: string) => document.querySelector(`[data-testid=${id}]`) as HTMLElement | null;
const sheetButton = (id: string, label: string) =>
  [...(sheet(id)?.querySelectorAll("button") ?? [])].find(
    (b) => b.textContent?.trim() === label,
  ) as HTMLButtonElement | undefined;

/** Feuille « Modifier » : ⇄ de la carte puis un des choix (lot 14b). */
const modify = async (w: VueWrapper, label: string) => {
  await w.get("[data-testid=card-modify]").trigger("click");
  await flushPromises();
  const b = sheetButton("modify-sheet", label) ?? sheetButton("activity-sheet", label);
  if (!b) throw new Error(`choix absent : ${label}`);
  b.click();
  await flushPromises();
};

const seanceEntry = (date: string, seance = "renfo", extra: Partial<JournalEntry> = {}) =>
  ({
    kind: "seance",
    id: `s-${date}-${seance}`,
    date,
    startedAt: `${date}T10:00:00.000Z`,
    seance,
    durationSec: 600,
    note: "",
    steps: [],
    ...extra,
  }) as JournalEntry;

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("HomeView", () => {
  test("pas de version à l'accueil", async () => {
    for (const bundle of [undefined, null]) {
      const { w } = await mountHome({ today: "2026-11-23", bundle });
      expect(w.find("[data-testid=version]").exists()).toBe(false);
      expect(w.text()).not.toContain("Version");
      w.unmount();
    }
  });

  // « Aujourd'hui » en surtitre, la date au palier Headline ; plus de bouton « Calendrier » (lot 17a :
  // l'onglet Suivi le remplace).
  test("en-tête : « Aujourd'hui », « Lundi 23 novembre » en titre, sans bouton Calendrier", async () => {
    const { w } = await mountHome({ today: "2026-11-23" });
    const head = w.get("[data-testid=home-head]");
    expect(head.text()).toContain("Aujourd'hui");
    const date = w.get("[data-testid=today-date]");
    expect(date.text()).toBe("Lundi 23 novembre");
    expect(date.classes()).toEqual(expect.arrayContaining(["text-xl", "font-bold"]));
    expect(date.classes()).not.toContain("underline");
    expect(date.find("svg").exists()).toBe(false);
    expect(w.find("[data-testid=month]").exists()).toBe(false);
    expect(head.find("[data-testid=back]").exists()).toBe(false);
    expect(head.get("[data-testid=to-calendar]").attributes("href")).toBe(
      "/calendrier?mois=2026-11",
    );
    expect(w.text()).not.toContain("lundi 23");
  });

  test("date longue (« Mercredi 30 septembre ») : une seule ligne, mois abrégé", async () => {
    const { w } = await mountHome({ today: "2026-09-30" });
    const date = w.get("[data-testid=today-date]");
    expect(date.text()).toBe("Mercredi 30 sept.");
    // Jamais deux lignes (pas de décalage d'un jour à l'autre), jamais de points de suspension.
    expect(date.classes()).toContain("whitespace-nowrap");
    for (const c of ["truncate", "line-clamp-1", "overflow-hidden"])
      expect(date.classes()).not.toContain(c);
    expect(date.element.parentElement!.classList.contains("min-w-0")).toBe(true);
    expect(w.get("[data-testid=home-head]").classes()).toContain("items-start");
  });

  test("accueil du jour : mois, date, une carte, sa flèche pleine, gestes et pied", async () => {
    const { w } = await mountHome({ today: "2026-11-23" });
    expect(card(w).attributes("data-state")).toBe("planned");
    expect(card(w).text()).toContain("Renfo");
    // Lot 20 : « Commencer » est sur la fiche ; la carte l'ouvre d'une flèche.
    expect(full(w).map((b) => b.attributes("data-testid"))).toEqual(["card-open"]);
    expect(card(w).get("[data-testid=card-open]").text()).toBe("Ouvrir la séance");
    expect(card(w).get("[data-testid=card-modify]").text()).toBe("Modifier");
    for (const t of ["Pas aujourd'hui", "Autre séance", "Commencer"])
      expect(w.text()).not.toContain(t);
    // Lot 14a : plus de pied de liens ; la navigation du bas vit dans App.vue (BottomNav).
    expect(w.find("nav").exists()).toBe(false);
    for (const t of ["Plus", "jours tenus", "manqué", "Imprévu"]) expect(w.text()).not.toContain(t);
  });

  test("titre et « Autre chose »", async () => {
    const { w, router } = await mountHome({ today: "2026-11-23" });
    await w.get("[data-testid=card-title]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.params.slug).toBe("renfo");
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-23" });
    await router.push("/");
    await flushPromises();
    await modify(w, "Autre séance ou activité");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("autre"));
    expect(router.currentRoute.value.query).toEqual({});
  });

  test("feuille « Modifier » : trois choix à contour, aucun plein", async () => {
    const { w } = await mountHome({ today: "2026-11-23" });
    await w.get("[data-testid=card-modify]").trigger("click");
    await flushPromises();
    const labels = [...sheet("modify-sheet")!.querySelectorAll("button[data-testid^=modify-]")].map(
      (b) => b.textContent?.trim(),
    );
    expect(labels).toEqual(["Reporter à demain", "Autre séance ou activité", "Pas aujourd'hui"]);
    expect(sheet("modify-sheet")!.querySelector('[data-variant="default"]')).toBeNull();
  });

  test("« Reporter à demain » : imprévu `moved` vers le lendemain libre, carte « À mardi » en étiquette", async () => {
    const { w, store } = await mountHome({ today: "2026-11-23" });
    await modify(w, "Reporter à demain");
    await vi.waitFor(() =>
      expect(store.journal[0]).toMatchObject({
        kind: "imprevu",
        id: imprevuId("2026-11-23", "renfo"),
        choice: "moved",
        to: "2026-11-24",
      }),
    );
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("moved");
    expect(card(w).get("[data-testid=card-state]").text()).toContain("À mardi");
    // La ligne d'info reste celle de la carte prévue : rien ne bouge.
    expect(card(w).find("[data-testid=card-summary]").exists()).toBe(false);
  });

  test("la flèche ouvre la fiche de la séance, rien n'est lancé", async () => {
    const { w, router, db } = await mountHome({ today: "2026-11-23" });
    await tap(w, "Ouvrir la séance");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.params.slug).toBe("renfo");
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-23" });
    expect(await db.session.get("current")).toBeUndefined();
  });

  test("jour sans séance : « Rien de prévu » et « Autre chose » seul", async () => {
    const { w } = await mountHome({ today: "2026-11-24" });
    expect(card(w).attributes("data-state")).toBe("empty");
    expect(card(w).find("[data-testid=card-add]").exists()).toBe(true);
    expect(w.find("[data-testid=add-extra]").exists()).toBe(false);
    expect(card(w).find("[data-testid=card-open]").exists()).toBe(false);
    expect(full(w)).toHaveLength(0);
  });

  test("sans programme : carte « Rien de prévu », pas de lien Programme", async () => {
    const noProg: Bundle = { ...bundleWith(), programme: null };
    const { w } = await mountHome({ today: "2026-11-23", bundle: noProg });
    expect(card(w).attributes("data-state")).toBe("empty");
    expect(buttons(w, "Programme")).toHaveLength(0);
  });

  test("accueil vide : bouton « Importer les séances » vers les Paramètres", async () => {
    const { w, router } = await mountHome({ today: "2026-11-23", bundle: null });
    expect(w.text()).toContain("Aucune séance pour l'instant.");
    expect(full(w)).toHaveLength(1);
    expect(full(w)[0]!.text()).toBe("Importer les séances");
    expect(w.text()).not.toMatch(/bundle(?!\.zip)/);
    await full(w)[0]!.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("settings"));
  });

  test("accueil vide : plus de pied, un seul bouton plein", async () => {
    const { w } = await mountHome({ today: "2026-11-23", bundle: null });
    expect(w.find("nav").exists()).toBe(false);
    expect(full(w)).toHaveLength(1);
  });

  describe("Pas aujourd'hui", () => {
    test("un tap : imprévu `dropped` sans raison, carte atténuée, « Remettre aujourd'hui » efface", async () => {
      const { w, store } = await mountHome({ today: "2026-11-23" });
      await modify(w, "Pas aujourd'hui");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      const e = store.journal[0]!;
      expect(e).toMatchObject({
        kind: "imprevu",
        id: imprevuId("2026-11-23", "renfo"),
        date: "2026-11-23",
        seance: "renfo",
        choice: "dropped",
        programme: "base",
        week: 4,
      });
      expect(e).not.toHaveProperty("reason");
      await flushPromises();
      expect(card(w).attributes("data-state")).toBe("dropped");
      expect(card(w).find(".line-through").exists()).toBe(false);
      expect(document.querySelector("[role=dialog]")).toBeNull();
      expect(full(w)).toHaveLength(0);

      await modify(w, "Remettre aujourd'hui");
      await vi.waitFor(() => expect(store.journal).toHaveLength(0));
      await flushPromises();
      expect(card(w).attributes("data-state")).toBe("planned");
    });

    test("retirée puis « Modifier » → « Reporter à demain » : même imprévu, décalé", async () => {
      const { w, store } = await mountHome({ today: "2026-11-23" });
      await modify(w, "Pas aujourd'hui");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      await flushPromises();
      await modify(w, "Reporter à demain");
      await vi.waitFor(() =>
        expect(store.journal[0]).toMatchObject({ choice: "moved", to: "2026-11-24" }),
      );
      expect(store.journal).toHaveLength(1);
      expect(store.journal[0]!.id).toBe(imprevuId("2026-11-23", "renfo"));
      await flushPromises();
      expect(card(w).attributes("data-state")).toBe("moved");
      expect(card(w).get("[data-testid=card-state]").text()).toContain("À mardi");
      expect(card(w).find("[data-testid=card-summary]").exists()).toBe(false);
      // Décalée : le même bouton la remet au jour.
      await modify(w, "Remettre aujourd'hui");
      await vi.waitFor(() => expect(store.journal).toHaveLength(0));
    });

    test("retirée puis « Autre chose » : la page propose à la place de la retirée", async () => {
      const { w, store, router } = await mountHome({ today: "2026-11-23" });
      await modify(w, "Pas aujourd'hui");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      await flushPromises();
      await modify(w, "Autre séance ou activité");
      await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/autre"));
    });

    test("karaté remplacé par une activité aujourd'hui : le crayon ouvre la durée, avec « Pas fait »", async () => {
      const marche: JournalEntry = {
        kind: "activity",
        id: "a-k",
        date: "2026-11-25",
        activity: "marche",
        label: "Marche",
        replaces: "karate",
        updatedAt: "2026-11-25T18:00:00.000Z",
      };
      const { w } = await mountHome({
        today: "2026-11-25",
        bundle: bundleWith({
          lun: { items: [{ seance: "renfo", main: true }] },
          mer: { items: [{ activity: "karate", label: "Karaté", main: true }] },
        }),
        journal: [marche],
      });
      expect(card(w).attributes("data-state")).toBe("done");
      expect(card(w).text()).toContain("Remplace Karaté");
      await card(w).get("[data-testid=card-modify]").trigger("click");
      await flushPromises();
      expect(sheet("modify-sheet")).toBeNull();
      expect(sheetButton("activity-sheet", "Enregistrer")).toBeDefined();
      expect(sheetButton("activity-sheet", "Pas fait")).toBeDefined();
    });

    test("sans jour libre : « Reporter à demain » quand même", async () => {
      const busy: Days = Object.fromEntries(
        (["lun", "mar", "mer", "jeu", "ven", "sam", "dim"] as const).map((d) => [
          d,
          { items: [{ seance: d === "lun" ? "renfo" : "mixte", main: true }] },
        ]),
      );
      const { w, store } = await mountHome({ today: "2026-11-23", bundle: bundleWith(busy) });
      await modify(w, "Pas aujourd'hui");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      await flushPromises();
      await w.get("[data-testid=card-modify]").trigger("click");
      await flushPromises();
      expect(document.querySelector("[data-testid=modify-restore]")).not.toBeNull();
      const moves = [...document.querySelectorAll("[data-testid=modify-move]")];
      expect(moves.map((b) => b.textContent?.trim())).toEqual(["Reporter à demain"]);
    });

    test("activité faite à la place : « Modifier » reporte la séance → `moved`", async () => {
      const activity: JournalEntry = {
        kind: "activity",
        id: "a1",
        date: "2026-11-23",
        activity: "footing",
        label: "Footing",
        durationMin: 40,
        replaces: "renfo",
      };
      const { w, store } = await mountHome({ today: "2026-11-23", journal: [activity] });
      // « Remplace … » sur sa propre ligne, sous le résumé.
      expect(card(w).get("[data-testid=card-summary]").text()).toBe("40 min");
      expect(card(w).get("[data-testid=card-replaces]").text()).toBe("Remplace Renfo");
      await modify(w, "Reporter à demain");
      await vi.waitFor(() => expect(store.journal).toHaveLength(2));
      expect(store.journal.find((e) => e.kind === "imprevu")).toMatchObject({
        seance: "renfo",
        choice: "moved",
        to: "2026-11-24",
      });
      await flushPromises();
      expect(card(w).attributes("data-state")).toBe("done");
      // Déjà reportée : il ne reste qu'à défaire l'activité.
      await w.get("[data-testid=card-modify]").trigger("click");
      await flushPromises();
      expect(document.querySelector("[data-testid=modify-move]")).toBeNull();
      expect(sheetButton("activity-sheet", "Pas fait")).toBeDefined();
    });
  });

  const pauseLine = (w: VueWrapper) => w.get("[data-testid=pause]");
  const pauseFait = (w: VueWrapper) =>
    pauseLine(w)
      .findAll("button")
      .find((b) => b.text() === "Fait")!;

  test("pause : « Fait » ajoute une déclaration, le texte passe à « 1 aujourd'hui », un bandeau « Annuler » paraît", async () => {
    const { w, store } = await mountHome({
      today: "2026-11-23",
      bundle: sansEtapes(bundleWith(), "bureau"),
    });
    // Lot 14a : titre et compte sur deux lignes (plus de « · » entre les deux).
    expect(pauseLine(w).get("a span").text()).toBe("Bureau");
    expect(pauseLine(w).get("[data-testid=row-sub]").text()).toBe("0 aujourd'hui");
    expect(w.find("[role=status]").exists()).toBe(false);
    await pauseFait(w).trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    expect(store.journal[0]).toMatchObject({ seance: "bureau", status: "declared" });
    expect(pauseLine(w).text()).toContain("1 aujourd'hui");
    expect(w.get("[role=status]").text()).toContain("Fait");
    // Lot 14d : collé au-dessus de la navigation du bas (il passait dessous à 360 px).
    expect(w.get("[role=status]").classes()).toEqual(
      expect.arrayContaining(["sticky", "bottom-24"]),
    );
    expect(card(w).attributes("data-state")).toBe("planned");
  });

  test("deux « Fait » puis « Annuler » : « 1 aujourd'hui »", async () => {
    const { w, store } = await mountHome({
      today: "2026-11-23",
      bundle: sansEtapes(bundleWith(), "bureau"),
    });
    for (const n of [1, 2]) {
      await pauseFait(w).trigger("click");
      await vi.waitFor(() => expect(store.journal).toHaveLength(n));
      await flushPromises();
    }
    expect(pauseLine(w).text()).toContain("2 aujourd'hui");
    await w.get("[data-testid=undo]").trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    expect(pauseLine(w).text()).toContain("1 aujourd'hui");
    expect(w.find("[role=status]").exists()).toBe(false);
  });

  test("le bandeau disparaît après 6 s", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const { w, store } = await mountHome({
        today: "2026-11-23",
        bundle: sansEtapes(bundleWith(), "bureau"),
      });
      await pauseFait(w).trigger("click");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      await flushPromises();
      expect(w.find("[role=status]").exists()).toBe(true);
      vi.advanceTimersByTime(5900);
      await flushPromises();
      expect(w.find("[role=status]").exists()).toBe(true);
      vi.advanceTimersByTime(200);
      await flushPromises();
      expect(w.find("[role=status]").exists()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  test("pause à étapes : ▶ dans le lien, plus de « Fait » d'un tap", async () => {
    const { w } = await mountHome({ today: "2026-11-23" });
    expect(pauseLine(w).find("[data-testid=row-open]").exists()).toBe(true);
    expect(pauseLine(w).findAll("button")).toHaveLength(0);
  });

  test("pause : le titre ouvre la séance de la pause", async () => {
    const { w, router } = await mountHome({ today: "2026-11-23" });
    await pauseLine(w).get("a").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.params.slug).toBe("bureau");
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-23" });
  });

  test("séance faite : « Faite », « Ajouter une note » → feuille → note et updatedAt", async () => {
    const { w, store } = await mountHome({
      today: "2026-11-23",
      journal: [seanceEntry("2026-11-23")],
    });
    expect(card(w).attributes("data-state")).toBe("done");
    expect(card(w).get("[data-testid=card-state]").text()).toContain("Faite");
    expect(card(w).get("[data-testid=card-minutes]").text()).toBe("10 min");
    expect(full(w)).toHaveLength(0);
    await tap(w, "Ajouter une note");
    await vi.waitFor(() => expect(sheet("note-sheet")).not.toBeNull());
    const area = sheet("note-sheet")!.querySelector("textarea")!;
    area.value = "Bien passé";
    area.dispatchEvent(new Event("input"));
    await flushPromises();
    sheetButton("note-sheet", "Enregistrer")!.click();
    await vi.waitFor(() =>
      expect(store.journal[0]).toMatchObject({ id: "s-2026-11-23-renfo", note: "Bien passé" }),
    );
    expect(store.journal).toHaveLength(1);
    expect(store.journal[0]).toHaveProperty("updatedAt");
  });

  test("séance arrêtée avec la séance encore là : « Reprendre » seul plein, l'exercice dans le résumé", async () => {
    const { w, router } = await mountHome({
      today: "2026-11-23",
      journal: [seanceEntry("2026-11-23", "renfo", { status: "stopped", plannedSteps: 2 })],
      session: { seance: "renfo", stepIndex: 1, startedAt: new Date(2026, 10, 23, 9).getTime() },
    });
    expect(card(w).attributes("data-state")).toBe("stopped");
    expect(full(w)).toHaveLength(1);
    expect(full(w)[0]!.text()).toBe("Reprendre");
    expect(card(w).get("[data-testid=card-summary]").text()).toBe("Exercice 2 sur 2");
    expect(w.find("[data-testid=session]").exists()).toBe(false);
    await full(w)[0]!.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
  });

  test("séance arrêtée : « Modifier » la reporte, sans bloc « séance en cours » à part", async () => {
    const { w, store } = await mountHome({
      today: "2026-11-23",
      journal: [seanceEntry("2026-11-23", "renfo", { status: "stopped", plannedSteps: 2 })],
      session: { seance: "renfo", stepIndex: 1, startedAt: new Date(2026, 10, 23, 9).getTime() },
    });
    await modify(w, "Reporter à demain");
    await vi.waitFor(() => expect(store.journal).toHaveLength(2));
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("moved");
    expect(w.find("[data-testid=session]").exists()).toBe(false);
    // Changer d'avis : la séance arrêtée revient, avec sa reprise.
    await modify(w, "Remettre aujourd'hui");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("stopped");
    expect(full(w)[0]!.text()).toBe("Reprendre");
  });

  describe("activité principale", () => {
    // Mercredi 04 : marche.
    test("« Fait » écrit l'activité ; « Ajouter une note » → le mot seul", async () => {
      const { w, store } = await mountHome({ today: "2026-11-04" });
      expect(full(w)).toHaveLength(1);
      await tap(w, "Fait");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toMatchObject({
        kind: "activity",
        date: "2026-11-04",
        activity: "marche",
        label: "Marche",
      });
      await flushPromises();
      expect(card(w).attributes("data-state")).toBe("done");
      await tap(w, "Ajouter une note");
      await vi.waitFor(() => expect(sheet("note-sheet")).not.toBeNull());
      const area = sheet("note-sheet")!.querySelector("textarea")!;
      area.value = "Au parc";
      area.dispatchEvent(new Event("input"));
      await flushPromises();
      sheetButton("note-sheet", "Enregistrer")!.click();
      await vi.waitFor(() => expect(store.journal[0]).toMatchObject({ note: "Au parc" }));
      expect(store.journal).toHaveLength(1);
      expect(store.journal[0]).toHaveProperty("updatedAt");
    });
  });

  describe("footing : « Fait » demande la durée et les kilomètres", () => {
    const parcours = {
      defaut: "tour",
      parcours: [{ id: "tour", nom: "Tour", km: 5, passages: ["A", "B"] }],
    };
    const footing = { activity: "footing" as const, label: "Footing" };
    const withRoutes = (days: Days) => ({ ...bundleWith(days), parcours });

    test("carte du jour : rien d'écrit avant la feuille, puis durée et parcours", async () => {
      const { w, store } = await mountHome({
        today: "2026-11-23",
        bundle: withRoutes({ lun: { items: [{ ...footing, main: true }] } }),
      });
      await tap(w, "Fait");
      await vi.waitFor(() => expect(sheet("activity-sheet")).not.toBeNull());
      expect(store.journal).toHaveLength(0);
      sheetButton("activity-sheet", "Fait")!.click();
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toMatchObject({
        kind: "activity",
        date: "2026-11-23",
        activity: "footing",
        durationMin: 30,
        distanceKm: 5,
        parcours: "tour",
      });
      await flushPromises();
      expect(card(w).attributes("data-state")).toBe("done");
    });

    test("déjà fait : « Modifier » corrige la distance et garde le mot", async () => {
      const { w, store } = await mountHome({
        today: "2026-11-23",
        bundle: withRoutes({ lun: { items: [{ ...footing, main: true }] } }),
        journal: [
          {
            kind: "activity",
            id: "a-2026-11-23-footing",
            date: "2026-11-23",
            ...footing,
            durationMin: 42,
            distanceKm: 5,
            parcours: "tour",
            note: "au frais",
            updatedAt: "2026-11-23T10:00:00.000Z",
          } as JournalEntry,
        ],
      });
      expect(card(w).attributes("data-state")).toBe("done");
      await w.get("[data-testid=card-modify]").trigger("click");
      await vi.waitFor(() => expect(sheet("activity-sheet")).not.toBeNull());
      sheet("activity-sheet")!
        .querySelector<HTMLElement>('[aria-label="Diminuer : Durée"]')!
        .click();
      await flushPromises();
      sheetButton("activity-sheet", "Enregistrer")!.click();
      await vi.waitFor(() => expect(store.journal[0]).toMatchObject({ durationMin: 37 }));
      expect(store.journal).toHaveLength(1);
      expect(store.journal[0]).toMatchObject({
        id: "a-2026-11-23-footing",
        distanceKm: 5,
        parcours: "tour",
        note: "au frais",
      });
    });

    test("rangée secondaire : la même feuille", async () => {
      const { w, store } = await mountHome({
        today: "2026-11-23",
        bundle: withRoutes({ lun: { items: [{ seance: "renfo", main: true }, footing] } }),
      });
      const row = w.get("[data-testid=secondary]").findAll("button");
      await row.find((b) => b.text() === "Fait")!.trigger("click");
      await vi.waitFor(() => expect(sheet("activity-sheet")).not.toBeNull());
      expect(store.journal).toHaveLength(0);
      sheetButton("activity-sheet", "Fait")!.click();
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toMatchObject({ durationMin: 30, distanceKm: 5 });
    });

    test("« Annuler » : le footing reste à faire", async () => {
      const { w, store } = await mountHome({
        today: "2026-11-23",
        bundle: withRoutes({ lun: { items: [{ ...footing, main: true }] } }),
      });
      await tap(w, "Fait");
      await vi.waitFor(() => expect(sheet("activity-sheet")).not.toBeNull());
      sheetButton("activity-sheet", "Annuler")!.click();
      await flushPromises();
      expect(store.journal).toHaveLength(0);
      expect(card(w).attributes("data-state")).toBe("planned");
    });
  });

  test("activité faite et note du jour : le carnet la montre", async () => {
    const act = {
      kind: "activity",
      id: "a-2026-11-04-marche",
      date: "2026-11-04",
      activity: "marche",
      label: "Marche",
      updatedAt: "2026-11-04T10:00:00.000Z",
    } as JournalEntry;
    const note = {
      kind: "note",
      id: "note-2026-11-04",
      date: "2026-11-04",
      text: "jambes lourdes",
      updatedAt: "2026-11-04T20:00:00.000Z",
    } as JournalEntry;
    const { w } = await mountHome({ today: "2026-11-04", journal: [act, note] });
    await w.get("[data-testid=card-note]").trigger("click");
    await vi.waitFor(() => expect(sheet("note-sheet")).not.toBeNull());
    expect(sheet("note-sheet")!.querySelector("[data-testid=note-day]")?.textContent).toContain(
      "jambes lourdes",
    );
  });

  test("élément secondaire : rangée, « Fait » déclare la séance", async () => {
    const days: Days = { lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] } };
    const { w, store } = await mountHome({
      today: "2026-11-23",
      bundle: sansEtapes(bundleWith(days), "kit"),
    });
    const mini = w.get("[data-testid=secondary]");
    expect(mini.text()).toContain("Kit");
    await mini
      .findAll("button")
      .find((b) => b.text() === "Fait")!
      .trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({ seance: "kit", status: "declared" });
    expect(full(w).map((b) => b.attributes("data-testid"))).toEqual(["card-open"]);
  });

  test("activité secondaire : ses minutes de la semaine dans la rangée", async () => {
    const row = async (minutes?: [number, number]) => {
      const days: Days = {
        lun: {
          items: [
            { seance: "renfo", main: true },
            { activity: "marche", label: "Marche", ...(minutes && { minutes }) },
          ],
        },
      };
      const { w } = await mountHome({ today: "2026-11-23", bundle: bundleWith(days) });
      return w.get("[data-testid=secondary]").text();
    };
    expect(await row([35, 40])).toContain("35–40 min");
    expect(await row()).not.toContain("min");
  });

  const miniDone = (w: VueWrapper) =>
    w
      .get("[data-testid=secondary]")
      .findAll("button")
      .find((b) => b.text() === "Fait")!;

  test("élément secondaire : « Fait » deux fois → la déclaration s'annule", async () => {
    const days: Days = { lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] } };
    const { w, store } = await mountHome({
      today: "2026-11-23",
      bundle: sansEtapes(bundleWith(days), "kit"),
    });
    await miniDone(w).trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    await miniDone(w).trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
  });

  test("« Fait » : bascule (aria-pressed) sur une rangée, simple bouton sur la pause", async () => {
    const days: Days = { lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] } };
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: sansEtapes(bundleWith(days), "kit", "bureau"),
    });
    expect(miniDone(w).attributes("aria-pressed")).toBe("false");
    expect(pauseFait(w).attributes("aria-pressed")).toBeUndefined();
  });

  test("élément secondaire à étapes : ▶ ouvre la fiche ; fait → bascule « Fait », retap défait", async () => {
    const days: Days = { lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] } };
    const { w, store, router } = await mountHome({
      today: "2026-11-23",
      bundle: bundleWith(days),
    });
    const mini = () => w.get("[data-testid=secondary]");
    expect(mini().find("[data-testid=row-open]").exists()).toBe(true);
    expect(mini().findAll("button")).toHaveLength(0);
    await mini().get("a").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.params.slug).toBe("kit");
    await store.addEntry(seanceEntry("2026-11-23", "kit", { status: "declared" }));
    await flushPromises();
    expect(mini().find("[data-testid=row-open]").exists()).toBe(false);
    expect(miniDone(w).attributes("aria-pressed")).toBe("true");
    await miniDone(w).trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
  });

  test("élément secondaire fait au lecteur : « Fait » ne l'efface pas", async () => {
    const days: Days = { lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] } };
    const { w, store } = await mountHome({
      today: "2026-11-23",
      bundle: bundleWith(days),
      journal: [seanceEntry("2026-11-23", "kit")],
    });
    await miniDone(w).trigger("click");
    await new Promise((r) => setTimeout(r, 100));
    await flushPromises();
    expect(store.journal).toHaveLength(1);
  });

  test("activité secondaire : « Fait » efface l'entrée simple d'abord, pas celle avec note plus récente", async () => {
    const days: Days = {
      lun: {
        items: [
          { seance: "renfo", main: true },
          { activity: "marche", label: "Marche" },
        ],
      },
    };
    const plain = {
      kind: "activity",
      id: "a-1",
      date: "2026-11-23",
      label: "Marche",
      activity: "marche",
      updatedAt: "2026-11-23T08:00:00.000Z",
    } as JournalEntry;
    const noted = {
      ...plain,
      id: "a-2",
      note: "x",
      updatedAt: "2026-11-23T18:00:00.000Z",
    } as JournalEntry;
    const { w, store } = await mountHome({
      today: "2026-11-23",
      bundle: bundleWith(days),
      journal: [plain, noted],
    });
    await miniDone(w).trigger("click");
    await vi.waitFor(() => expect(store.journal.map((e) => e.id)).toEqual(["a-2"]));
  });

  test("activité secondaire avec note et durée : « Fait » la défait, la note reste au jour", async () => {
    const days: Days = {
      lun: {
        items: [
          { seance: "renfo", main: true },
          { activity: "marche", label: "Marche" },
        ],
      },
    };
    const walk: JournalEntry = {
      kind: "activity",
      id: "a-1",
      date: "2026-11-23",
      label: "Marche",
      activity: "marche",
      durationMin: 30,
      note: "Sous la pluie",
    } as JournalEntry;
    const { w, store } = await mountHome({
      today: "2026-11-23",
      bundle: bundleWith(days),
      journal: [walk],
    });
    await miniDone(w).trigger("click");
    await vi.waitFor(() =>
      expect(store.journal).toMatchObject([
        { kind: "note", date: "2026-11-23", text: "Sous la pluie" },
      ]),
    );
    await flushPromises();
    expect(miniDone(w).attributes("aria-pressed")).toBe("false");
  });

  test("séance prévue à la place : la flèche ouvre la fiche avec ?replaces=<slug>", async () => {
    const replaced: JournalEntry = {
      kind: "imprevu",
      id: imprevuId("2026-11-23", "renfo"),
      date: "2026-11-23",
      seance: "renfo",
      choice: "replaced",
      replacement: "mixte",
    };
    const { w, router } = await mountHome({ today: "2026-11-23", journal: [replaced] });
    expect(card(w).text()).toContain("Mixte");
    expect(card(w).text()).toContain("Remplace Renfo");
    await tap(w, "Ouvrir la séance");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.params.slug).toBe("mixte");
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-23", replaces: "renfo" });
  });

  test("séance prévue à la place : le titre ouvre la remplaçante avec ?replaces=<slug>", async () => {
    const replaced: JournalEntry = {
      kind: "imprevu",
      id: imprevuId("2026-11-23", "renfo"),
      date: "2026-11-23",
      seance: "renfo",
      choice: "replaced",
      replacement: "mixte",
    };
    const { w, router } = await mountHome({ today: "2026-11-23", journal: [replaced] });
    await w.get("[data-testid=card-title]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.params.slug).toBe("mixte");
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-23", replaces: "renfo" });
  });

  test("activité principale : ni « Pas aujourd'hui » ni « Voir » (R9)", async () => {
    const { w } = await mountHome({ today: "2026-11-04" }); // mercredi : marche
    const labels = card(w)
      .findAll("button")
      .map((b) => b.text().replace(/\s+/g, " ").trim());
    expect(labels).toEqual(["Fait", "Modifier", "Ajouter une note"]);
  });

  test("activité principale : « Modifier » la reporte, puis « Fait » se défait", async () => {
    const { w, store } = await mountHome({ today: "2026-11-04" });
    await modify(w, "Reporter à demain");
    await vi.waitFor(() =>
      expect(store.journal[0]).toMatchObject({
        kind: "imprevu",
        seance: "marche",
        choice: "moved",
      }),
    );
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("moved");
    await modify(w, "Remettre aujourd'hui");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
    await flushPromises();
    await tap(w, "Fait");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    await modify(w, "Pas fait");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("planned");
  });

  test("« Ajouter » sous la carte : page des choix en plus", async () => {
    const { w, router } = await mountHome({ today: "2026-11-23" });
    await w.get("[data-testid=add-extra]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("autre"));
    expect(router.currentRoute.value.query).toEqual({ ajout: "1" });
  });

  describe("bande de la semaine", () => {
    test("bande présente par défaut, sans rangée de dates", async () => {
      const { w } = await mountHome({ today: "2026-11-23" });
      expect(w.find("[data-testid=week-strip]").exists()).toBe(true);
      expect(w.find("[data-testid=week-nav]").exists()).toBe(false);
    });

    test("« Montrer la semaine » décoché : plus de bande sur l'accueil", async () => {
      localStorage.setItem("accueil-semaine", "false");
      try {
        const { w } = await mountHome({ today: "2026-11-23" });
        expect(w.find("[data-testid=week-strip]").exists()).toBe(false);
      } finally {
        localStorage.removeItem("accueil-semaine");
      }
    });

    test("marques et icônes tirées de la carte de chaque jour", async () => {
      const { w } = await mountHome({
        today: "2026-11-04",
        journal: [seanceEntry("2026-11-02")],
      });
      const mark = (d: string) =>
        w.get(`[data-testid=day-${d}] [data-mark]`).attributes("data-mark");
      expect(mark("lun")).toBe("done");
      expect(mark("mer")).toBe("planned");
      expect(mark("mar")).toBe("none");
      // Séance sans type : rond vide, pas d'icône neutre.
      expect(w.get("[data-testid=day-lun]").find("svg").exists()).toBe(false);
      expect(w.get("[data-testid=day-mar]").find("svg").exists()).toBe(false);
      expect(w.text()).not.toContain("pas fait");
    });

    test("jour retiré : marque `dropped`", async () => {
      const { w } = await mountHome({
        today: "2026-11-23",
        journal: [
          {
            kind: "imprevu",
            id: imprevuId("2026-11-23", "renfo"),
            date: "2026-11-23",
            seance: "renfo",
            choice: "dropped",
          },
        ],
      });
      expect(w.get("[data-testid=day-lun] [data-mark]").attributes("data-mark")).toBe("dropped");
    });

    test("toucher un autre jour de la bande ouvre /jour/:date", async () => {
      const { w, router } = await mountHome({ today: "2026-11-04" });
      await w.get("[data-testid=day-mer]").trigger("click"); // aujourd'hui : rien
      await flushPromises();
      expect(router.currentRoute.value.name).toBe("home");
      await w.get("[data-testid=day-lun]").trigger("click");
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("day"));
      expect(router.currentRoute.value.params.date).toBe("2026-11-02");
    });

    test("jour changé, appli ouverte : la carte suit le nouveau jour", async () => {
      // Dimanche 22 (rien) → lundi 23 (« renfo »).
      const { w, store } = await mountHome({ today: "2026-11-22" });
      expect(card(w).attributes("data-state")).toBe("empty");
      appDeps.today = () => "2026-11-23";
      await store.refreshToday();
      await flushPromises();
      expect(w.get("[data-testid=day-lun]").attributes("aria-current")).toBe("page");
      expect(card(w).attributes("data-state")).toBe("planned");
      expect(card(w).find("[data-testid=card-open]").exists()).toBe(true);
      expect(w.text()).toContain("Lundi 23 novembre");
    });

    test("le jour choisi de la bande est aujourd'hui", async () => {
      const { w } = await mountHome({ today: "2026-11-04" });
      const cur = w.findAll("[data-testid=week-strip] [aria-current]");
      expect(cur).toHaveLength(1);
      expect(cur[0]!.attributes("aria-current")).toBe("page");
      expect(cur[0]!.attributes("data-testid")).toBe("day-mer");
      expect(cur[0]!.classes()).toContain("bg-select"); // lot 14a : tuile inversée, plus de contour épais
    });

    test("plus de sélection : aucun jour pressé", async () => {
      const { w } = await mountHome({ today: "2026-11-04" });
      expect(w.find("[data-testid=week-strip] [aria-pressed]").exists()).toBe(false);
    });
  });

  describe("séance en cours", () => {
    test("la séance du jour : la carte dit « Reprendre », seul bouton plein", async () => {
      const { w, router } = await mountHome({
        today: "2026-11-23",
        session: { seance: "renfo", stepIndex: 0, startedAt: new Date(2026, 10, 23, 9).getTime() },
      });
      expect(card(w).attributes("data-state")).toBe("running");
      expect(full(w)).toHaveLength(1);
      expect(full(w)[0]!.text()).toBe("Reprendre");
      await full(w)[0]!.trigger("click");
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
    });

    test("une autre séance : Reprendre seul plein, la carte garde ses gestes, Commencer en contour", async () => {
      const { w } = await mountHome({
        today: "2026-11-23",
        session: { stepIndex: 3, startedAt: new Date(2026, 10, 22, 10).getTime() },
      });
      const block = w.get("[data-testid=session]");
      expect(block.text()).toContain("Mixte");
      expect(block.text()).toContain("Exercice 4 sur");
      expect(block.text()).toContain("commencée hier");
      expect(buttons(w, "Abandonner")).toHaveLength(0);
      expect(full(w)).toHaveLength(1);
      expect(full(w)[0]!.text()).toBe("Reprendre");
      expect(card(w).text()).toContain("Renfo");
      expect(card(w).get("[data-testid=card-open]").attributes("data-variant")).toBe("outline");
      expect(card(w).find("[data-testid=card-modify]").exists()).toBe(true);
    });

    test("Commencer pendant une autre séance : ouvre la fiche, rien n'est arrêté (la fiche demande)", async () => {
      const { w, store, router } = await mountHome({
        today: "2026-11-23",
        session: { stepIndex: 2, startedAt: new Date(2026, 10, 23, 7).getTime() },
      });
      await tap(w, "Ouvrir la séance");
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
      expect(document.querySelector("[data-testid=replace-session]")).toBeNull();
      expect(store.journal).toHaveLength(0);
      expect(store.session?.seance).toBe("mixte");
    });

    test("séance finie trouvée au chargement : écrite au journal, plus de séance en cours", async () => {
      const { w, store } = await mountHome({
        today: "2026-11-23",
        session: { stepIndex: 1, startedAt: new Date(2026, 10, 23, 8).getTime(), finished: true },
      });
      expect(w.find("[data-testid=unsaved]").exists()).toBe(false);
      expect(store.session).toBeNull();
      expect(store.journal.some((e) => e.kind === "seance" && e.seance === "mixte")).toBe(true);
      expect(w.text()).not.toContain("Séance à enregistrer");
    });

    test("séance en cours absente du bundle : slug en titre", async () => {
      const { w, db, store } = await mountHome({
        today: "2026-11-23",
        session: { stepIndex: 0, startedAt: new Date(2026, 10, 23, 9).getTime() },
      });
      const row = (await db.session.get("current"))!;
      await db.session.put({ ...row, seance: "disparue" });
      await store.load();
      await flushPromises();
      expect(w.get("[data-testid=session]").text()).toContain("disparue");
      expect(buttons(w, "Reprendre")).toHaveLength(1);
    });
  });
});

describe("repli « En plus, si tu veux » (lot 24)", () => {
  const days: Days = {
    lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] },
    mar: { items: [{ seance: "mixte", main: true }] },
  };
  const fold = (w: VueWrapper) => w.get("[data-testid=extra-fold]");

  test("replié d'office ; compte exact : secondaires et pauses, « Ajouter » dedans sans compter", async () => {
    const { w } = await mountHome({ today: "2026-11-23", bundle: bundleWith(days) });
    expect((fold(w).element as HTMLDetailsElement).open).toBe(false);
    const rows =
      fold(w).findAll("[data-testid=secondary] > div").length +
      fold(w).findAll("[data-testid=pause]").length;
    expect(rows).toBeGreaterThan(1);
    expect(fold(w).get("summary").text()).toBe(`En plus, si tu veux · ${rows}`);
    expect(fold(w).findAll("[data-testid=add-extra]")).toHaveLength(1);
    expect(w.findAll("[data-testid=add-extra]")).toHaveLength(1);
  });

  test("le compte ne bouge pas quand une rangée est faite", async () => {
    const { w, store } = await mountHome({ today: "2026-11-23", bundle: bundleWith(days) });
    const before = fold(w).get("summary").text();
    await store.addEntry(seanceEntry("2026-11-23", "kit", { status: "declared" }));
    await flushPromises();
    expect(fold(w).get("summary").text()).toBe(before);
  });

  test("les séances de chaque jour restent hors du repli", async () => {
    const b = bundleWith(days);
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: {
        ...b,
        seances: b.seances.map((s) => (s.slug === "kit" ? { ...s, daily: true } : s)),
      },
    });
    expect(w.get("[data-testid=daily]").text()).toContain("Kit");
    expect(fold(w).text()).not.toContain("Kit");
  });

  test("élément principal fait : une phrase, ni compte ni série ; rien avant", async () => {
    const before = await mountHome({ today: "2026-11-23", bundle: bundleWith(days) });
    expect(before.w.find("[data-testid=day-held]").exists()).toBe(false);
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: bundleWith(days),
      journal: [seanceEntry("2026-11-23")],
    });
    expect(w.get("[data-testid=day-held]").text()).toBe(
      "C'est tenu pour aujourd'hui. Le reste est en plus.",
    );
  });

  test("séance arrêtée : le jour n'est pas dit tenu", async () => {
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: bundleWith(days),
      journal: [seanceEntry("2026-11-23", "renfo", { status: "stopped" })],
    });
    expect(w.find("[data-testid=day-held]").exists()).toBe(false);
  });

  test("séance en cours et « Annuler » : hors du repli", async () => {
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: sansEtapes(bundleWith(days), "bureau"),
      session: { stepIndex: 0, startedAt: new Date(2026, 10, 23, 9).getTime() },
    });
    expect(w.find("[data-testid=session]").exists()).toBe(true);
    expect(fold(w).find("[data-testid=session]").exists()).toBe(false);
    await fold(w)
      .get("[data-testid=pause]")
      .findAll("button")
      .find((b) => b.text() === "Fait")!
      .trigger("click");
    await vi.waitFor(() => expect(w.find("[data-testid=undo]").exists()).toBe(true));
    expect(fold(w).find("[data-testid=undo]").exists()).toBe(false);
  });
});

describe("bilan de départ (lot 18)", () => {
  const dep = (slug: string, order: number): Repere => ({
    slug,
    kind: "nombre",
    label: slug,
    how: [],
    paliers: [5, 10],
    every: 1,
    order,
    part: "force",
    depart: true,
  });
  const a = dep("pompes", 1);
  const b = dep("tractions", 2);
  const withDepart = (programme: boolean): Bundle => {
    const base = { ...bundleWith(), reperes: [a, b] };
    if (programme) return base;
    delete (base as { programme?: unknown }).programme;
    return base;
  };
  const noted = (r: Repere): JournalEntry =>
    releveEntry({ repere: r, date: "2026-11-20", value: 6, now: "2026-11-20T08:00:00.000Z" });

  test("départ manquant, programme présent : il remplace la séance du jour, qui passe en rangée", async () => {
    const { w } = await mountHome({ today: "2026-11-23", bundle: withDepart(true) });
    expect(w.find("[data-testid=day-card]").exists()).toBe(false);
    expect(w.find("[data-testid=depart-row]").exists()).toBe(false);
    expect(w.get("[data-testid=depart-card] [data-variant=default]").text()).toBe("Commencer");
    expect(w.get("[data-testid=main-row]").text()).toContain("Renfo");
    // Hors du repli : la séance prévue n'est jamais cachée derrière le bilan (lot 24).
    expect(w.get("[data-testid=extra-fold]").text()).not.toContain("Renfo");
    expect(full(w)).toHaveLength(1);
    expect(w.text()).not.toContain("Le test de la semaine");
  });

  test("départ manquant, séance du jour déjà faite : sa carte reste, le départ en rangée", async () => {
    const { w, router } = await mountHome({
      today: "2026-11-23",
      bundle: withDepart(true),
      journal: [
        declaredSeanceEntry({
          date: "2026-11-23",
          seance: "renfo",
          now: "2026-11-23T08:00:00.000Z",
        }),
      ],
    });
    expect(w.find("[data-testid=day-card]").exists()).toBe(true);
    expect(w.find("[data-testid=depart-card]").exists()).toBe(false);
    const row = w.get("[data-testid=depart-row]");
    expect(row.text()).toContain("Bilan de départ");
    expect(row.get("[data-testid=row-sub]").text()).toBe("25 min");
    expect(w.text()).not.toContain("Le test de la semaine");
    await row.get("a").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("depart");
  });

  test("programme null : la carte de départ remplace la carte du jour", async () => {
    const { w, router } = await mountHome({ today: "2026-11-23", bundle: withDepart(false) });
    expect(w.find("[data-testid=day-card]").exists()).toBe(false);
    expect(w.find("[data-testid=depart-row]").exists()).toBe(false);
    const c = w.get("[data-testid=depart-card]");
    expect(full(w)).toHaveLength(1);
    expect(c.get("[data-variant=default]").text()).toBe("Commencer");
    await c.get("[data-variant=default]").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("depart");
  });

  test("programme null et séance en cours : carte de départ et bandeau « Reprendre » ensemble", async () => {
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: withDepart(false),
      session: { stepIndex: 1, startedAt: new Date(2026, 10, 23, 8).getTime() },
    });
    expect(w.find("[data-testid=depart-card]").exists()).toBe(true);
    expect(w.find("[data-testid=day-card]").exists()).toBe(false);
    expect(w.get("[data-testid=session]").text()).toContain("Mixte");
    expect(full(w)).toHaveLength(1);
    expect(full(w)[0]!.text()).toBe("Reprendre");
    expect(w.get("[data-testid=depart-card] button").attributes("data-variant")).toBe("outline");
  });

  test("un relevé départ déjà là : « Reprendre »", async () => {
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: withDepart(false),
      journal: [noted(a)],
    });
    expect(w.get("[data-testid=depart-card] [data-variant=default]").text()).toBe("Reprendre");
  });

  test("départ fait ou aucun repère départ : ni rangée ni carte", async () => {
    const done = await mountHome({
      today: "2026-11-23",
      bundle: withDepart(false),
      journal: [noted(a), noted(b)],
    });
    expect(done.w.find("[data-testid=depart-card]").exists()).toBe(false);
    expect(done.w.find("[data-testid=depart-row]").exists()).toBe(false);
    const none = await mountHome({ today: "2026-11-23", bundle: bundleWith() });
    expect(none.w.find("[data-testid=depart-card]").exists()).toBe(false);
    expect(none.w.find("[data-testid=depart-row]").exists()).toBe(false);
  });
});
