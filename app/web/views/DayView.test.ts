// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { RouterView } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { createTrackedHistory } from "../../test/memory-history";
import { makeDb } from "../db";
import { previous } from "../composables/useBack";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import DayView from "./DayView.vue";

/**
 * Comme le programme de démo : depuis le lundi 2026-11-30, lun Renfo (+ Matériel), mer Marche,
 * jeu Renfo (+ Mixte, Bureau).
 */
const bundle: Bundle = {
  ...bundleFixture,
  programme: {
    ...programmeFixture,
    start: "2026-11-30",
    schedule: programmeFixture.schedule.map((w) => ({
      ...w,
      days: {
        lun: { items: [{ seance: "renfo", main: true }, { seance: "materiel" }] },
        mer: { items: [{ activity: "marche", label: "Marche", main: true }] },
        jeu: {
          items: [{ seance: "renfo", main: true }, { seance: "mixte" }, { seance: "bureau" }],
        },
      },
    })),
  },
};

const TODAY = "2026-12-02"; // mercredi

/** Séance « chaque jour » du bundle de test (le studio fictif n'en porte pas). */
const withDaily = (b: Bundle): Bundle => ({
  ...b,
  seances: [
    ...b.seances,
    {
      slug: "matin",
      title: "Mobilité du matin",
      type: "mobilite",
      daily: true,
      phases: [{ title: "Corps", steps: [{ id: "cou", label: "Cou" }] }],
    },
  ],
});
/** Idem, et la semaine type cite « matin » en secondaire le lundi, en principal le mardi. */
const withDailyCited = (b: Bundle, main = false): Bundle => {
  const d = withDaily(b);
  return {
    ...d,
    programme: {
      ...d.programme!,
      schedule: d.programme!.schedule.map((w) => ({
        ...w,
        days: {
          ...w.days,
          lun: {
            items: [{ seance: "renfo", main: true }, { seance: "materiel" }, { seance: "matin" }],
          },
          ...(main && { mar: { items: [{ seance: "matin", main: true }] } }),
        },
      })),
    },
  };
};

async function mountDay(
  date: string,
  journal: JournalEntry[] = [],
  b: Bundle = bundle,
  from?: string,
  routerView = false,
) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({ id: "current", bundle: b, importedAt: "2026-11-01T08:00:00.000Z" });
  if (journal.length) await db.journal.bulkPut(journal);
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createTrackedHistory());
  if (from) await router.push(from);
  await router.push(`/jour/${date}`);
  await router.isReady();
  // Dans un `RouterView` quand la page doit pouvoir être quittée (le retour change de vue).
  const w = mount(routerView ? RouterView : DayView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, store, router };
}

const buttons = (w: VueWrapper, label: string) =>
  w.findAll("button, a").filter((b) => b.text().replace(/\s+/g, " ").trim() === label);
const tap = async (w: VueWrapper, label: string) => {
  const b = buttons(w, label)[0];
  if (!b) throw new Error(`bouton absent : ${label}`);
  await b.trigger("click");
  await flushPromises();
};
const card = (w: VueWrapper) => w.get("[data-testid=day-card]");
/** Feuille « Modifier » (portail dans `body`) : contrôle de la carte puis un des choix (lot 14b). */
const modify = async (w: VueWrapper, label: string) => {
  await w.get("[data-testid=card-modify]").trigger("click");
  await flushPromises();
  const b = [
    ...document.querySelectorAll<HTMLButtonElement>(
      "[data-testid=modify-sheet] button, [data-testid=activity-sheet] button",
    ),
  ].find((x) => x.textContent?.trim() === label) as HTMLButtonElement | undefined;
  if (!b) throw new Error(`choix absent : ${label}`);
  b.click();
  await flushPromises();
};
const full = (w: VueWrapper) => w.findAll('[data-variant="default"]');

const seanceEntry = (date: string, seance: string, extra: Partial<JournalEntry> = {}) =>
  ({
    kind: "seance",
    id: `s-${date}-${seance}`,
    date,
    startedAt: `${date}T10:00:00.000Z`,
    seance,
    durationSec: 600,
    note: "",
    steps: [
      {
        id: "pompes",
        state: "done",
        planned: { sets: 3, reps: 10 },
        done: { sets: 3, reps: 10 },
      },
    ],
    ...extra,
  }) as JournalEntry;

const velo = (date: string): JournalEntry => ({
  kind: "activity",
  id: `a-${date}-velo`,
  date,
  activity: "velo",
  label: "Vélo",
  updatedAt: `${date}T18:00:00.000Z`,
});

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("DayView", () => {
  test("titre « Lundi 30 novembre »", async () => {
    const { w } = await mountDay("2026-11-30");
    expect(w.get("h1").text()).toBe("Lundi 30 novembre");
  });

  test("tête comme à l'accueil : surtitre (« Hier », « Jour passé », « Jour à venir »), pas de retour ni de bouton Calendrier", async () => {
    expect((await mountDay("2026-11-30")).w.get("[data-testid=day-relation]").text()).toBe(
      "Jour passé",
    );
    const { w } = await mountDay("2026-12-07");
    expect(w.get("[data-testid=day-relation]").text()).toBe("Jour à venir");
    expect(w.find("[data-testid=back]").exists()).toBe(false);
    expect(w.find("[data-testid=month]").exists()).toBe(false);
    const cal = w.get("[data-testid=to-calendar]");
    expect(cal.attributes("href")).toBe("/calendrier?mois=2026-12");
    expect(cal.attributes("aria-label")).toBe("Calendrier");
  });

  test("lecture seule : jamais de « Commencer », ni passé ni à venir", async () => {
    for (const d of ["2026-11-30", "2026-12-07"]) {
      const { w } = await mountDay(d);
      expect(buttons(w, "Commencer")).toHaveLength(0);
      expect(w.find("[data-testid=row-play]").exists()).toBe(false);
      w.unmount();
    }
  });

  test("« Imprimer » : absent tant que le réglage est coupé", async () => {
    localStorage.removeItem("imprimer-jour");
    const { w } = await mountDay("2026-11-30");
    expect(w.find("[data-testid=print-day]").exists()).toBe(false);
  });

  test("jour avec fiche : bouton à bord Imprimer (icône + libellé) vers le jour et la semaine", async () => {
    localStorage.setItem("imprimer-jour", "true");
    const { w } = await mountDay("2026-11-30"); // lundi, semaine 1 du bloc
    const link = w.get("[data-testid=print-day]");
    expect(link.text()).toBe("Imprimer");
    expect(link.find("svg").exists()).toBe(true);
    expect(link.classes()).toContain("border-border-strong");
    expect(link.classes()).toContain("min-h-12");
    expect(link.attributes("href")).toBe("/imprimer/jour/lun?semaine=1");
  });

  test("lundi de la semaine 2 : lien avec ?semaine=2", async () => {
    localStorage.setItem("imprimer-jour", "true");
    const { w } = await mountDay("2026-12-07");
    expect(w.get("[data-testid=print-day]").attributes("href")).toBe(
      "/imprimer/jour/lun?semaine=2",
    );
  });

  test("jour sans fiche ou hors programme : pas de lien Imprimer", async () => {
    localStorage.setItem("imprimer-jour", "true");
    expect((await mountDay("2026-12-01")).w.find("[data-testid=print-day]").exists()).toBe(false); // mardi, rien de prévu
    expect((await mountDay("2026-11-23")).w.find("[data-testid=print-day]").exists()).toBe(false); // avant le programme
  });

  test("date invalide : retour à l'accueil, aussi quand seule la date change", async () => {
    const { router } = await mountDay("2026-11-30");
    expect(router.currentRoute.value.name).toBe("day");
    await router.push("/jour/2026-02-30"); // même route, autre paramètre
    expect(router.currentRoute.value.name).toBe("home");
    await router.push("/jour/2026-11-30");
    await router.push("/jour/demain");
    expect(router.currentRoute.value.name).toBe("home");
    await router.push("/jour/2026-13-45");
    expect(router.currentRoute.value.name).toBe("home");
  });

  test("/jour/<aujourd'hui> : l'accueil", async () => {
    const { router } = await mountDay("2026-11-30");
    await router.push(`/jour/${TODAY}`);
    expect(router.currentRoute.value.name).toBe("home");
  });

  test("jour passé prévu : Fait écrit une séance déclarée datée du jour vu", async () => {
    const { w, store } = await mountDay("2026-11-30");
    expect(card(w).text()).toContain("Renfo");
    expect(full(w).map((b) => b.text())).toEqual(["Fait"]);
    expect(buttons(w, "Commencer")).toHaveLength(0);
    expect(w.find("[data-testid=pause]").exists()).toBe(false);
    await tap(w, "Fait");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({
      kind: "seance",
      date: "2026-11-30",
      seance: "renfo",
      status: "declared",
    });
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("done");
  });

  test("Fait puis « Pas fait » : l'entrée est effacée, la carte revient à prévue", async () => {
    const { w, store } = await mountDay("2026-11-30");
    await tap(w, "Fait");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    // Séance déclarée : pas de « Voir » sur la carte, « Modifier » la défait.
    expect(
      card(w)
        .findAll("button")
        .filter((b) => b.text().trim() === "Voir"),
    ).toHaveLength(0);
    await modify(w, "Pas fait");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("planned");
  });

  test("« Fait » avec une note et une durée : « Pas fait » le défait, la note reste au jour", async () => {
    const { w, store } = await mountDay("2026-11-30", [
      {
        kind: "activity",
        id: "a-1",
        date: "2026-11-30",
        activity: "marche",
        label: "Marche",
        durationMin: 30,
        note: "Appuyé par erreur",
        replaces: "renfo",
        updatedAt: "2026-11-30T18:00:00.000Z",
      },
    ]);
    expect(card(w).attributes("data-state")).toBe("done");
    await modify(w, "Pas fait");
    await vi.waitFor(() =>
      expect(store.journal).toMatchObject([
        { kind: "note", date: "2026-11-30", text: "Appuyé par erreur" },
      ]),
    );
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("planned");
  });

  test("Pas faite : imprévu dropped sans raison daté du jour vu ; « Remettre ce jour-là » l'efface", async () => {
    const { w, store } = await mountDay("2026-11-30");
    await modify(w, "Pas faite");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    const e = store.journal[0]!;
    expect(e).toMatchObject({
      kind: "imprevu",
      date: "2026-11-30",
      seance: "renfo",
      choice: "dropped",
      week: 1,
    });
    expect(e).not.toHaveProperty("reason");
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("dropped");
    await modify(w, "Remettre ce jour-là");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
  });

  test("Pas ce jour-là un jour de la semaine 2 : l'imprévu porte la semaine 2, pas la courante", async () => {
    const { w, store } = await mountDay("2026-12-07");
    expect(store.currentWeek).toBe(1);
    await modify(w, "Autre jour");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({
      kind: "imprevu",
      date: "2026-12-07",
      programme: "base",
      week: 2,
    });
  });

  test("jour passé : une séance secondaire faite n'apparaît qu'une fois", async () => {
    const { w } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "materiel"),
      velo("2026-11-30"),
    ]);
    const secondary = w.get("[data-testid=secondary]"); // rangée, titre « Aussi prévu »
    expect(secondary.text()).toContain("Matériel");
    expect(w.get("[data-testid=also]").text()).not.toContain("Matériel");
    expect(w.get("[data-testid=also]").text()).toContain("Vélo");
    expect(w.text().split("Matériel")).toHaveLength(2);
  });

  test("jour à venir : Pas ce jour-là puis « Reporter à vendredi »", async () => {
    const { w, store } = await mountDay("2026-12-03");
    expect(full(w)).toHaveLength(0);
    // Lot 14b : « Ne change que ce jour. » se lit dans la feuille « Modifier », plus sur la carte.
    expect(w.text()).not.toContain("Ne change que ce jour.");
    await w.get("[data-testid=card-modify]").trigger("click");
    await flushPromises();
    expect(document.querySelector("[data-testid=modify-sheet]")!.textContent).toContain(
      "Ne change que ce jour.",
    );
    // Jour à venir : les secondaires se voient, sans « Fait » ; pas de pause.
    expect(w.get("[data-testid=secondary]").text()).toContain("Mixte");
    expect(w.findAll("button").filter((b) => b.text() === "Fait")).toHaveLength(0);
    expect(w.find("[data-testid=pause]").exists()).toBe(false);
    await modify(w, "Autre jour");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]).toMatchObject({ date: "2026-12-03", choice: "dropped" });
    await flushPromises();
    await modify(w, "Reporter à vendredi");
    await vi.waitFor(() =>
      expect(store.journal[0]).toMatchObject({ choice: "moved", to: "2026-12-04" }),
    );
  });

  test("jour à venir, activité prévue : « Modifier » seul", async () => {
    const { w } = await mountDay("2026-12-09");
    expect(card(w).text()).toContain("Marche");
    expect(
      card(w)
        .findAll("button")
        .map((b) => b.text().trim()),
    ).toEqual(["Modifier"]);
  });

  test("« Autre séance » d'un jour passé porte la date", async () => {
    const { w, router } = await mountDay("2026-11-30");
    await modify(w, "Autre séance ou activité");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("autre"));
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-30" });
  });

  test("titre d'un jour à venir : la séance avec la date", async () => {
    const { w, router } = await mountDay("2026-12-03");
    await w.get("[data-testid=card-title]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("seance"));
    expect(router.currentRoute.value.params.slug).toBe("renfo");
    expect(router.currentRoute.value.query).toEqual({ date: "2026-12-03" });
  });

  test("jour passé fait au lecteur : le titre ouvre la fiche de la séance", async () => {
    const { w, router } = await mountDay("2026-11-30", [seanceEntry("2026-11-30", "renfo")]);
    expect(card(w).attributes("data-state")).toBe("done");
    await w.get("[data-testid=card-title]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/seance/renfo"));
  });

  test("jour passé : Aussi ce jour-là liste une activité non principale", async () => {
    const { w, router } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo"),
      velo("2026-11-30"),
      seanceEntry("2026-11-30", "mixte"),
    ]);
    const also = w.get("[data-testid=also]");
    expect(also.text()).toContain("Aussi ce jour-là");
    expect(also.text()).toContain("Vélo");
    expect(also.text()).toContain("Mixte");
    // La séance de la carte n'y est pas répétée.
    expect(also.text()).not.toContain("Renfo");
    // Pas de « Voir » ; le titre ouvre l'entrée, seulement pour la séance avec étapes.
    expect(also.findAll("a, button").filter((b) => b.text().trim() === "Voir")).toHaveLength(0);
    const titles = also.findAll("button").filter((b) => b.attributes("aria-pressed") === undefined);
    expect(titles).toHaveLength(1);
    await titles[0]!.trigger("click");
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe("/jour/2026-11-30/entree/s-2026-11-30-mixte"),
    );
  });

  test("jour passé arrêté : le titre ouvre la fiche de la séance", async () => {
    const { w, router } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo", { status: "stopped", plannedSteps: 4 }),
    ]);
    expect(card(w).attributes("data-state")).toBe("stopped");
    await w.get("[data-testid=card-title]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/seance/renfo"));
  });

  test("jour passé arrêté : Fait déclare la séance, « Pas fait » revient à arrêtée", async () => {
    const { w, store } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo", { status: "stopped", plannedSteps: 4 }),
    ]);
    expect(full(w).map((b) => b.text())).toEqual(["Fait"]);
    await tap(w, "Fait");
    await vi.waitFor(() => expect(store.journal).toHaveLength(2));
    expect(store.journal.find((e) => e.id !== "s-2026-11-30-renfo")).toMatchObject({
      kind: "seance",
      date: "2026-11-30",
      seance: "renfo",
      status: "declared",
    });
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("done");
    await modify(w, "Pas fait");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    expect(card(w).attributes("data-state")).toBe("stopped");
  });

  test("séance secondaire arrêtée : « Fait » la déclare, un second tap l'annule", async () => {
    const { w, store } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "materiel", { status: "stopped", plannedSteps: 4 }),
    ]);
    const fait = () =>
      w
        .get("[data-testid=secondary]")
        .findAll("button")
        .find((b) => b.text().trim() === "Fait")!;
    expect(fait().attributes("aria-pressed")).toBe("false");
    await fait().trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(2));
    expect(store.journal.find((e) => e.id !== "s-2026-11-30-materiel")).toMatchObject({
      seance: "materiel",
      status: "declared",
    });
    await flushPromises();
    expect(fait().attributes("aria-pressed")).toBe("true");
    await fait().trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    expect(store.journal[0]!.id).toBe("s-2026-11-30-materiel");
  });

  test("deux entrées de la même séance secondaire : la seconde reste dans Aussi ce jour-là", async () => {
    const { w } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "materiel", { id: "m-1", startedAt: "2026-11-30T08:00:00.000Z" }),
      seanceEntry("2026-11-30", "materiel", { id: "m-2", startedAt: "2026-11-30T18:00:00.000Z" }),
    ]);
    expect(w.get("[data-testid=secondary]").text()).toContain("Matériel");
    expect(w.get("[data-testid=also]").text()).toContain("Matériel");
    expect(w.text().split("Matériel")).toHaveLength(3);
  });

  test("jour hors programme : carte vide, seulement ce qui a été fait", async () => {
    // Jeudi 26 novembre : avant le début du programme (le jeudi y porte Renfo).
    const { w } = await mountDay("2026-11-26", [velo("2026-11-26")]);
    expect(card(w).attributes("data-state")).toBe("empty");
    expect(w.text()).not.toContain("Renfo");
    expect(w.text()).not.toContain("Mixte");
    expect(w.find("[data-testid=secondary]").exists()).toBe(false);
    expect(w.get("[data-testid=also]").text()).toContain("Vélo");
  });

  test("AlsoDone : pas de bouton « Voir », le titre ouvre l'entrée", async () => {
    const { w, router } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo"),
      seanceEntry("2026-11-30", "mixte"),
    ]);
    const also = w.get("[data-testid=also]");
    expect(also.text()).not.toContain("Voir");
    const btn = also.get("button");
    expect(btn.text()).toContain("Mixte");
    expect(btn.classes()).toContain("min-h-12");
    expect(btn.find("svg").exists()).toBe(false);
    expect(also.find("p.truncate").exists()).toBe(false);
    await btn.trigger("click");
    await vi.waitFor(() =>
      expect(router.currentRoute.value.path).toBe("/jour/2026-11-30/entree/s-2026-11-30-mixte"),
    );
  });

  test("AlsoDone : line-clamp-2 sans block", async () => {
    const { w } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo"),
      seanceEntry("2026-11-30", "mixte"),
      velo("2026-11-30"),
    ]);
    const spans = w.findAll("[data-testid=also] .line-clamp-2");
    expect(spans.length).toBeGreaterThanOrEqual(4);
    for (const s of spans) expect(s.classes()).not.toContain("block");
  });

  test("AlsoDone sans détail : titre en texte, seul contrôle « Fait »", async () => {
    const { w } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo"),
      velo("2026-11-30"),
    ]);
    const also = w.get("[data-testid=also]");
    expect(also.text()).toContain("Vélo");
    const controls = also.findAll("button, a");
    expect(controls.map((c) => c.attributes("aria-label"))).toEqual(["Fait : Vélo"]);
    expect(controls[0]!.attributes("aria-pressed")).toBe("true");
  });

  test("AlsoDone : « Fait » défait une activité avec note et durée, la note reste au jour", async () => {
    const { w, store } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo"),
      { ...velo("2026-11-30"), durationMin: 40, note: "Vent de face" } as JournalEntry,
    ]);
    await w.get("[data-testid=also] [aria-pressed]").trigger("click");
    await vi.waitFor(() =>
      expect(store.journal.map((e) => e.kind).sort()).toEqual(["note", "seance"]),
    );
    expect(store.journal.find((e) => e.kind === "note")).toMatchObject({
      date: "2026-11-30",
      text: "Vent de face",
    });
    await flushPromises();
    expect(w.find("[data-testid=also]").exists()).toBe(false);
  });

  test("AlsoDone : une séance faite au lecteur ne se défait pas", async () => {
    const { w } = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "renfo"),
      seanceEntry("2026-11-30", "mixte"),
    ]);
    expect(w.find("[data-testid=also] [aria-pressed]").exists()).toBe(false);
  });

  test("jour sans entrée : pas de section Aussi ce jour-là", async () => {
    const { w } = await mountDay("2026-11-30");
    expect(w.find("[data-testid=also]").exists()).toBe(false);
  });

  const dailyFait = (w: VueWrapper) =>
    w
      .get("[data-testid=daily]")
      .findAll("button")
      .find((b) => b.text() === "Fait")!;

  test("intertitre « Aussi au programme » à venir ; un jour passé ne liste pas ce qui n'a pas été fait", async () => {
    const future = (await mountDay("2026-12-07")).w; // lundi : renfo + matériel
    expect(future.get("[data-testid=secondary]").get("h2").text()).toBe("Aussi au programme");
    const past = (await mountDay("2026-11-30")).w;
    expect(past.find("[data-testid=secondary]").exists()).toBe(false);
    expect(past.find("[data-testid=daily]").exists()).toBe(false);
  });

  test("jour passé : « Ajouter » mène au choix, à cette date", async () => {
    const { w, router } = await mountDay("2026-11-30");
    await w.get("[data-testid=add-extra]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("autre"));
    expect(router.currentRoute.value.query).toEqual({ date: "2026-11-30", ajout: "1" });
  });

  describe("carnet de la carte", () => {
    const write = async (w: VueWrapper, text: string) => {
      await w.get("[data-testid=card-note]").trigger("click");
      await flushPromises();
      const sheet = document.querySelector("[data-testid=note-sheet]")!;
      expect(sheet.querySelector("[data-testid=pain-open]")).toBeNull();
      const area = sheet.querySelector("textarea")!;
      area.value = text;
      area.dispatchEvent(new Event("input"));
      [...sheet.querySelectorAll("button")]
        .find((b) => b.textContent?.trim() === "Enregistrer")!
        .click();
      await flushPromises();
    };
    const dayNote = (text: string): JournalEntry => ({
      kind: "note",
      id: "note-2026-11-30",
      date: "2026-11-30",
      text,
      updatedAt: "2026-11-30T20:00:00.000Z",
    });

    test("jour passé prévu, pas fait : la note du jour s'écrit, sans imprévu, la carte reste à faire", async () => {
      const { w, store } = await mountDay("2026-11-30");
      expect(w.get("[data-testid=card-note]").text()).toBe("Ajouter une note");
      const state = card(w).attributes("data-state");
      await write(w, "trop de vent");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toMatchObject({
        kind: "note",
        id: "note-2026-11-30",
        date: "2026-11-30",
        text: "trop de vent",
      });
      await flushPromises();
      expect(store.journal.some((e) => e.kind === "imprevu")).toBe(false);
      expect(card(w).attributes("data-state")).toBe(state);
      expect(w.find("[data-testid=card-note-dot]").exists()).toBe(true);
      expect(w.get("[data-testid=card-note]").text()).toBe("Modifier la note");
    });

    test("note du jour déjà écrite sur un jour sans rien de prévu : le carnet reste là", async () => {
      const free = await mountDay("2026-11-23", [
        { ...dayNote("avant"), id: "note-2026-11-23", date: "2026-11-23" },
      ]);
      expect(free.w.find("[data-testid=card-note-dot]").exists()).toBe(true);
    });

    test("vider la note du jour éteint le point et efface l'entrée", async () => {
      const { w, store } = await mountDay("2026-11-30", [dayNote("trop de vent")]);
      expect(w.find("[data-testid=card-note-dot]").exists()).toBe(true);
      await write(w, "");
      await vi.waitFor(() => expect(store.journal).toHaveLength(0));
      expect(w.find("[data-testid=card-note-dot]").exists()).toBe(false);
      const all = await store.exportEntries();
      expect(all).toHaveLength(1);
      expect(all[0]).toMatchObject({ kind: "note", id: "note-2026-11-30", removed: true });
    });

    test("note vide sur un jour sans note : rien n'est écrit", async () => {
      const { w, store } = await mountDay("2026-11-30");
      await write(w, "");
      expect(await store.exportEntries()).toHaveLength(0);
    });

    test("séance faite et note du jour : point allumé, note du jour en texte, la feuille écrit la séance", async () => {
      const { w, store } = await mountDay("2026-11-30", [
        seanceEntry("2026-11-30", "renfo"),
        dayNote("jambes lourdes"),
      ]);
      expect(w.find("[data-testid=card-note-dot]").exists()).toBe(true);
      await w.get("[data-testid=card-note]").trigger("click");
      await flushPromises();
      const sheet = document.querySelector("[data-testid=note-sheet]")!;
      expect(sheet.querySelector("[data-testid=note-day]")?.textContent).toContain(
        "jambes lourdes",
      );
      expect(sheet.querySelector("textarea")!.value).toBe("");
      const area = sheet.querySelector("textarea")!;
      area.value = "bien passée";
      area.dispatchEvent(new Event("input"));
      [...sheet.querySelectorAll("button")]
        .find((b) => b.textContent?.trim() === "Enregistrer")!
        .click();
      await flushPromises();
      await vi.waitFor(() =>
        expect(store.journal.find((e) => e.kind === "seance")).toMatchObject({
          note: "bien passée",
        }),
      );
      expect(store.journal.find((e) => e.kind === "note")).toMatchObject({
        text: "jambes lourdes",
      });
    });

    test("ancien imprévu avec note : toujours modifiable, sans note du jour créée", async () => {
      const old: JournalEntry = {
        kind: "imprevu",
        id: "imprevu-2026-11-30-renfo",
        date: "2026-11-30",
        seance: "renfo",
        choice: "dropped",
        note: "trop de vent",
        updatedAt: "2026-11-30T08:00:00.000Z",
      } as JournalEntry;
      const { w, store } = await mountDay("2026-11-30", [old]);
      expect(w.find("[data-testid=card-note-dot]").exists()).toBe(true);
      await write(w, "");
      await vi.waitFor(() => expect(store.journal[0]).not.toHaveProperty("note"));
      expect(store.journal).toHaveLength(1);
      expect(store.journal[0]!.kind).toBe("imprevu");
    });
  });

  test("« Petits plus » : la séance daily y est, avec son lien", async () => {
    const { w } = await mountDay("2026-12-07", [], withDaily(bundle));
    const section = w.get("[data-testid=daily]");
    expect(section.get("h2").text()).toBe("Petits plus");
    expect(section.text()).toContain("Mobilité du matin");
    expect(section.get("a").attributes("href")).toBe("/seance/matin?date=2026-12-07");
  });

  test("séance daily citée en secondaire par le programme : une seule rangée, sous « Petits plus »", async () => {
    const { w } = await mountDay("2026-12-07", [], withDailyCited(bundle));
    expect(w.text().split("Mobilité du matin")).toHaveLength(2);
    expect(w.get("[data-testid=daily]").text()).toContain("Mobilité du matin");
    expect(w.get("[data-testid=secondary]").text()).not.toContain("Mobilité du matin");
  });

  test("séance daily élément principal : grande carte, rien sous « Petits plus »", async () => {
    const { w } = await mountDay("2026-12-01", [], withDailyCited(bundle, true));
    expect(card(w).text()).toContain("Mobilité du matin");
    expect(w.find("[data-testid=daily]").exists()).toBe(false);
  });

  test("bundle sans séance daily ni quick : pas d'intertitre « Petits plus »", async () => {
    const b: Bundle = { ...bundle, seances: bundle.seances.filter((s) => !s.quick) };
    const { w } = await mountDay("2026-11-30", [], b);
    expect(w.text()).not.toContain("Petits plus");
  });

  test("jour passé, séance daily déclarée : sa case la défait, la rangée disparaît ; faite au lecteur : la case ne fait rien", async () => {
    const { w, store } = await mountDay(
      "2026-11-30",
      [seanceEntry("2026-11-30", "matin", { status: "declared", steps: [] })],
      withDaily(bundle),
    );
    expect(dailyFait(w).attributes("aria-pressed")).toBe("true");
    await dailyFait(w).trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
    await flushPromises();
    expect(w.find("[data-testid=daily]").exists()).toBe(false);

    const real = await mountDay(
      "2026-11-30",
      [seanceEntry("2026-11-30", "matin")],
      withDaily(bundle),
    );
    expect(dailyFait(real.w).attributes("aria-pressed")).toBe("true");
    await dailyFait(real.w).trigger("click");
    await new Promise((r) => setTimeout(r, 100));
    await flushPromises();
    expect(real.store.journal).toHaveLength(1);
    expect(dailyFait(real.w).attributes("aria-pressed")).toBe("true");
  });

  test.each([
    ["daily", "matin"],
    ["secondary", "materiel"],
  ])(
    "séance déclarée avec note (%s) : « Fait » la défait, la note reste au jour",
    async (zone, slug) => {
      const { w, store } = await mountDay(
        "2026-11-30",
        [seanceEntry("2026-11-30", slug, { status: "declared", steps: [], note: "Bien passé" })],
        withDaily(bundle),
      );
      await w.get(`[data-testid=${zone}] [aria-pressed=true]`).trigger("click");
      await vi.waitFor(() =>
        expect(store.journal).toMatchObject([
          { kind: "note", date: "2026-11-30", text: "Bien passé" },
        ]),
      );
    },
  );

  test("séance daily faite au lecteur puis déclarée le même jour : faite au lecteur : la bascule n'efface rien, la déclaration reste sous Aussi", async () => {
    const { w, store } = await mountDay(
      "2026-11-30",
      [
        seanceEntry("2026-11-30", "matin", { id: "r-1" }),
        seanceEntry("2026-11-30", "matin", { id: "d-1", status: "declared", steps: [] }),
      ],
      withDaily(bundle),
    );
    expect(w.get("[data-testid=daily]").text().split("Mobilité du matin")).toHaveLength(2);
    expect(dailyFait(w).attributes("aria-pressed")).toBe("true");
    await dailyFait(w).trigger("click");
    await new Promise((r) => setTimeout(r, 100));
    await flushPromises();
    expect(store.journal).toHaveLength(2); // faite au lecteur : rien ne s'efface
    // La déclaration, elle, reste listée sous « Aussi ce jour-là ».
    expect(w.get("[data-testid=also]").text()).toContain("Mobilité du matin");
  });

  test("jour à venir : secondaires et daily visibles, aucune bascule", async () => {
    const { w } = await mountDay("2026-12-07", [], withDailyCited(bundle)); // lundi suivant
    expect(w.get("[data-testid=secondary]").text()).toContain("Matériel");
    expect(w.get("[data-testid=daily]").text()).toContain("Mobilité du matin");
    expect(w.findAll("button").filter((b) => b.text() === "Fait")).toHaveLength(0);
  });

  test("jour passé avec deux pauses : texte « Bureau · 2 », aucun bouton ; sans pause : rien", async () => {
    const two = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "bureau", { id: "b-1", status: "declared", steps: [] }),
      seanceEntry("2026-11-30", "bureau", { id: "b-2", status: "declared", steps: [] }),
    ]);
    const line = two.w.get("[data-testid=pause]");
    // Lot 14a : titre et compte sur deux lignes (plus de « · » entre les deux).
    expect(line.get("a span").text()).toBe("Bureau");
    expect(line.get("[data-testid=row-sub]").text()).toBe("2");
    expect(line.findAll("button")).toHaveLength(0);
    const none = await mountDay("2026-11-30");
    expect(none.w.find("[data-testid=pause]").exists()).toBe(false);
  });

  test("séance secondaire remplacée (`replaces`) : rangée faite ; arrêtée : pas faite", async () => {
    const light = seanceEntry("2026-11-30", "mixte", {
      replaces: "materiel",
    } as Partial<JournalEntry>);
    const replaced = await mountDay("2026-11-30", [light]);
    const fait = (w: VueWrapper) =>
      w
        .get("[data-testid=secondary]")
        .findAll("button")
        .find((b) => b.text() === "Fait")!;
    expect(fait(replaced.w).attributes("aria-pressed")).toBe("true");
    const stopped = await mountDay("2026-11-30", [
      seanceEntry("2026-11-30", "mixte", {
        status: "stopped",
        plannedSteps: 4,
        replaces: "materiel",
      } as Partial<JournalEntry>),
      seanceEntry("2026-11-30", "materiel", { status: "stopped", plannedSteps: 4 }),
    ]);
    expect(fait(stopped.w).attributes("aria-pressed")).toBe("false");
  });

  describe("bande de la semaine", () => {
    const strip = (w: VueWrapper) => w.get("[data-testid=week-strip]");
    const path = (r: { currentRoute: { value: { fullPath: string } } }) =>
      r.currentRoute.value.fullPath;

    test("la bande montre la semaine du jour vu", async () => {
      const { w } = await mountDay("2026-12-03");
      const nums = strip(w)
        .findAll("button")
        .map((b) => b.find("span.text-base").text());
      expect(nums).toEqual(["30", "01", "02", "03", "04", "05", "06"]); // lot 14a : deux chiffres
      expect(strip(w).get("[aria-current=page]").attributes("data-testid")).toBe("day-jeu");
      expect(strip(w).get("[aria-current=date]").attributes("data-testid")).toBe("day-mer");
    });

    test("jour hors programme, avant le premier jour du journal : bande présente, marques vides", async () => {
      const { w } = await mountDay("2026-06-10");
      expect(strip(w).findAll("button")).toHaveLength(7);
      // Une semaine sans marque garde la même hauteur : feuilleter ne déplace rien.
      expect(w.findAll('[data-testid=week-strip] [data-mark="none"]')).toHaveLength(7);
      for (const b of strip(w).findAll("button")) expect(b.classes()).toContain("min-h-20");
      expect(strip(w).get("[aria-current=page]").attributes("data-testid")).toBe("day-mer");
    });

    test("réglage « Montrer la semaine » décoché : la page d'un jour garde sa bande", async () => {
      localStorage.setItem("accueil-semaine", "false");
      try {
        const { w } = await mountDay("2026-12-03");
        expect(w.find("[data-testid=week-strip]").exists()).toBe(true);
        expect(w.find("[data-testid=week-nav]").exists()).toBe(false);
      } finally {
        localStorage.removeItem("accueil-semaine");
      }
    });

    test("toucher un autre jour : router.replace vers ce jour", async () => {
      const { w, router } = await mountDay("2026-12-03");
      const replace = vi.spyOn(router, "replace");
      const push = vi.spyOn(router, "push");
      await strip(w).get("[data-testid=day-lun]").trigger("click");
      await flushPromises();
      expect(replace).toHaveBeenCalledWith({ name: "day", params: { date: "2026-11-30" } });
      expect(push).not.toHaveBeenCalled();
      expect(path(router)).toBe("/jour/2026-11-30");
    });

    test("toucher aujourd'hui : router.replace vers l'accueil", async () => {
      const { w, router } = await mountDay("2026-12-03");
      const replace = vi.spyOn(router, "replace");
      const push = vi.spyOn(router, "push");
      await strip(w).get("[data-testid=day-mer]").trigger("click");
      await flushPromises();
      expect(replace).toHaveBeenCalledWith({ name: "home" });
      expect(push).not.toHaveBeenCalled();
      expect(path(router)).toBe("/");
    });

    test("toucher aujourd'hui depuis l'accueil : retour arrière, pas de second accueil", async () => {
      const { w, router } = await mountDay("2026-12-03", [], bundle, "/", true);
      const replace = vi.spyOn(router, "replace");
      await strip(w).get("[data-testid=day-mer]").trigger("click");
      await vi.waitFor(() => expect(path(router)).toBe("/"));
      expect(replace).not.toHaveBeenCalled();
      expect(previous(router)).toBeNull();
    });

    test("trois jours parcourus par la bande : un seul retour ramène à l'origine", async () => {
      const { w, router } = await mountDay("2026-12-03", [], bundle, "/suivi", true);
      for (const k of ["lun", "ven", "sam"]) {
        await strip(w).get(`[data-testid=day-${k}]`).trigger("click");
        await flushPromises();
      }
      expect(path(router)).toBe("/jour/2026-12-05");
      router.back();
      await flushPromises();
      expect(path(router)).toBe("/suivi");
    });
  });
});

test("le coach a répondu à une note du jour : une ligne ouvre Notes sur ce jour", async () => {
  const note: JournalEntry = {
    kind: "note",
    id: "note-2026-11-30",
    date: "2026-11-30",
    text: "Fatigué",
    updatedAt: "2026-11-30T20:00:00.000Z",
  };
  const answered: Bundle = {
    ...bundle,
    reponses: [{ date: "2026-12-01", entry: note.id, note: "Fatigué", text: "Repos." }],
  };
  const { w } = await mountDay("2026-11-30", [note], answered);
  const line = w.get("[data-testid=day-reponse]");
  expect(line.text()).toBe("Le coach a répondu");
  expect(line.attributes("href")).toBe("/suivi/notes?jour=2026-11-30");
  expect(w.text()).not.toContain("Repos.");
});
