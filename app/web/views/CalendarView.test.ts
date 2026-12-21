// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { RepereFrontmatter, type Repere } from "../../domain/reperes";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import CalendarView from "./CalendarView.vue";
import DayView from "./DayView.vue";
import HomeView from "./HomeView.vue";

const demo: Repere = {
  ...RepereFrontmatter.parse({ label: "Test démo", kind: "nombre", paliers: [5] }),
  slug: "demo",
};

/**
 * Programme inventé de 4 semaines depuis le lundi 2026-11-02 : lun Renfo, mer Marche ; la
 * semaine 2 change les pompes ; un test prévu le jeudi de la semaine 2 (12 novembre).
 */
const bundle: Bundle = {
  ...bundleFixture,
  reperes: [demo],
  programme: {
    ...programmeFixture,
    goal: "Tenir trois séances par semaine",
    rules: [{ title: "Règles", items: ["Un palier à la fois"] }],
    tests: [{ week: 2, day: "jeu", repere: "demo" }],
  },
};

const TODAY = "2026-11-09"; // lundi, semaine 2
const PAST = "2026-11-02"; // lundi, semaine 1
const FUTURE = "2026-11-16"; // lundi, semaine 3
const EMPTY = "2026-11-13"; // vendredi, rien de prévu
const TEST_DAY = "2026-11-12"; // jeudi, test prévu seul

type Opts = { b?: Bundle; journal?: JournalEntry[]; today?: string };

async function setup(o: Opts = {}) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.checkMs = 0;
  appDeps.today = () => o.today ?? TODAY;
  await db.bundle.put({
    id: "current",
    bundle: o.b ?? bundle,
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  if (o.journal?.length) await db.journal.bulkPut(o.journal);
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  return store;
}

async function mountAt<C>(component: C, path: string, o: Opts = {}) {
  const store = await setup(o);
  const router = makeRouter(createMemoryHistory());
  await router.push(path);
  await router.isReady();
  const w = mount(component as never, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w, store, router };
}
const mountCal = (o: Opts & { path?: string } = {}) =>
  mountAt(CalendarView, o.path ?? "/calendrier", o);

const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
const sheet = (id: string) => document.querySelector(`[data-testid=${id}]`) as HTMLElement | null;
const modifyLabels = () =>
  [...(sheet("modify-sheet")?.querySelectorAll("button[data-testid^=modify-]") ?? [])].map((b) =>
    norm(b.textContent),
  );

async function openDay(w: VueWrapper, date: string) {
  await w.get(`[data-testid="cal-${date}"]`).trigger("click");
  await flushPromises();
  return sheet("day-sheet");
}

beforeEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CalendarView", () => {
  test("barre compacte « Calendrier » avec retour ; carte programme puis mois", async () => {
    const { w } = await mountCal();
    expect(w.find("[data-testid=detail-bar]").exists()).toBe(true);
    expect(w.get("h1").text()).toBe("Calendrier");
    expect(w.find("[data-testid=back]").exists()).toBe(true);
    const order = w
      .findAll("[data-testid=programme-card], [data-testid=cal-month]")
      .map((x) => x.attributes("data-testid"));
    expect(order).toEqual(["programme-card", "cal-month"]);
    expect(w.find("[data-testid=month-held]").exists()).toBe(false);
  });

  test("carte programme fermée : nom, semaine en cours, un segment par semaine", async () => {
    const { w } = await mountCal();
    const toggle = w.get("[data-testid=programme-toggle]");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(w.get("[data-testid=programme-name]").text()).toBe("Programme de base");
    expect(w.get("[data-testid=programme-where]").text()).toBe(
      "Semaine 2 sur 4 · jusqu'au 29 novembre",
    );
    expect(
      w.findAll("[data-testid=programme-week]").map((x) => x.attributes("data-state")),
    ).toEqual(["past", "current", "next", "next"]);
    expect(w.find("[data-testid=programme-body]").exists()).toBe(false);
  });

  test("carte programme ouverte : objectif, changement de la semaine, chaque semaine, règles", async () => {
    const { w } = await mountCal();
    await w.get("[data-testid=programme-toggle]").trigger("click");
    expect(w.get("[data-testid=programme-toggle]").attributes("aria-expanded")).toBe("true");
    const body = w.get("[data-testid=programme-body]");
    expect(body.get("[data-testid=programme-goal]").text()).toBe("Tenir trois séances par semaine");
    expect(body.get("[data-testid=programme-changes]").text()).toContain("Cette semaine");
    expect(body.findAll("[data-testid=programme-change]").map((x) => x.text())).toEqual([
      "Pompes 3 × 12 rép. · repos 60 s",
    ]);
    expect(body.findAll("[data-testid=programme-line]").length).toBeGreaterThan(0);
    expect(body.text()).toContain("Chaque semaine");
    expect(body.findAll("[data-testid=programme-rule]")).toHaveLength(1);
    await w.get("[data-testid=programme-toggle]").trigger("click");
    expect(w.find("[data-testid=programme-body]").exists()).toBe(false);
  });

  test("semaine sans changement : pas de « Cette semaine »", async () => {
    // Semaine 3 : rien ne change par rapport à la 2.
    const { w } = await mountCal({ today: FUTURE });
    await w.get("[data-testid=programme-toggle]").trigger("click");
    expect(w.find("[data-testid=programme-changes]").exists()).toBe(false);
  });

  test("sans programme : pas de carte, le mois reste", async () => {
    const { w } = await mountCal({ b: { ...bundle, programme: null } });
    expect(w.find("[data-testid=programme-card]").exists()).toBe(false);
    expect(w.find("[data-testid=cal-month]").exists()).toBe(true);
  });

  test("test prévu : point en coin de tuile, dit au lecteur d'écran", async () => {
    const { w } = await mountCal();
    const tile = w.get(`[data-testid="cal-${TEST_DAY}"]`);
    expect(tile.find("[data-test-dot]").exists()).toBe(true);
    expect(tile.attributes("aria-label")).toContain(", test prévu");
    expect(w.get(`[data-testid="cal-${EMPTY}"]`).find("[data-test-dot]").exists()).toBe(false);
  });

  // Une sortie à vélo en octobre ouvre le mois d'avant dans la plage.
  const velo: JournalEntry = {
    kind: "activity",
    id: "a-2026-10-20",
    date: "2026-10-20",
    activity: "velo",
    label: "Vélo",
    updatedAt: "2026-10-20T18:00:00.000Z",
  };

  test("‹ › : mois dans l'URL par replace", async () => {
    const { w, router } = await mountCal({ journal: [velo] });
    const replace = vi.spyOn(router, "replace");
    await w.get("[data-testid=month-prev]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.query.mois).toBe("2026-10"));
    expect(replace).toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("calendrier");
  });

  test("?mois=2026-10 : octobre affiché", async () => {
    const { w } = await mountCal({ journal: [velo], path: "/calendrier?mois=2026-10" });
    expect(w.get("[data-testid=cal-month]").attributes("data-month")).toBe("2026-10");
  });

  test("toucher un jour ouvre la feuille, sans navigation", async () => {
    const { w, router } = await mountCal();
    const push = vi.spyOn(router, "push");
    const s = await openDay(w, FUTURE);
    expect(s).not.toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("calendrier");
    expect(norm(s!.querySelector("h2")?.textContent)).toBe("Lundi 16 novembre");
    const lines = [...s!.querySelectorAll("[data-testid=day-sheet-line]")].map((l) =>
      norm(l.textContent),
    );
    expect(lines[0]).toContain("Renfo");
    expect(lines[0]).toContain("Prévu");
  });

  test("jour à venir : « Modifier » et « Voir le jour », aucun bouton plein", async () => {
    const { w } = await mountCal();
    const s = await openDay(w, FUTURE);
    expect(s!.querySelector("[data-testid=day-sheet-modify]")).not.toBeNull();
    const link = s!.querySelector("[data-testid=day-sheet-open]") as HTMLAnchorElement;
    expect(norm(link.textContent)).toBe("Voir le jour");
    expect(link.getAttribute("href")).toBe(`/jour/${FUTURE}`);
    expect(s!.querySelector('[data-variant="default"]')).toBeNull();
  });

  test("aujourd'hui : « Voir le jour » mène à l'accueil", async () => {
    const { w } = await mountCal();
    const s = await openDay(w, TODAY);
    expect(
      (s!.querySelector("[data-testid=day-sheet-open]") as HTMLAnchorElement).getAttribute("href"),
    ).toBe("/");
  });

  test("jour passé : « Voir le jour » seul", async () => {
    const { w } = await mountCal();
    const s = await openDay(w, PAST);
    expect(s!.querySelector("[data-testid=day-sheet-modify]")).toBeNull();
    expect(s!.querySelector("[data-testid=day-sheet-open]")).not.toBeNull();
  });

  test("jour vide : « Rien de prévu ce jour-là », pas de « Modifier »", async () => {
    const { w } = await mountCal();
    const s = await openDay(w, EMPTY);
    expect(norm(s!.querySelector("[data-testid=day-sheet-empty]")?.textContent)).toBe(
      "Rien de prévu ce jour-là",
    );
    expect(s!.querySelectorAll("[data-testid=day-sheet-line]")).toHaveLength(0);
    expect(s!.querySelector("[data-testid=day-sheet-modify]")).toBeNull();
    expect(s!.querySelector("[data-testid=day-sheet-open]")).not.toBeNull();
  });

  test("jour d'un test seul : le test est listé, pas de « Modifier »", async () => {
    const { w } = await mountCal();
    const s = await openDay(w, TEST_DAY);
    const lines = [...s!.querySelectorAll("[data-testid=day-sheet-line]")].map((l) =>
      norm(l.textContent),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("Test démo");
    expect(lines[0]).toContain("Test prévu");
    expect(s!.querySelector("[data-testid=day-sheet-modify]")).toBeNull();
  });

  test("« Modifier » aujourd'hui : mêmes choix qu'à l'accueil ; un choix agit sur ce jour", async () => {
    const home = await mountAt(HomeView, "/");
    await home.w.get("[data-testid=card-modify]").trigger("click");
    await flushPromises();
    const homeChoices = modifyLabels();
    expect(homeChoices.length).toBeGreaterThan(0);
    home.w.unmount();
    document.body.innerHTML = "";

    const { w, store } = await mountCal();
    const s = await openDay(w, TODAY);
    (s!.querySelector("[data-testid=day-sheet-modify]") as HTMLButtonElement).click();
    await flushPromises();
    expect(modifyLabels()).toEqual(homeChoices);
    const drop = sheet("modify-sheet")!.querySelector(
      "[data-testid=modify-drop]",
    ) as HTMLButtonElement;
    drop.click();
    await vi.waitFor(() =>
      expect(store.journal).toEqual([
        expect.objectContaining({ kind: "imprevu", date: TODAY, choice: "dropped" }),
      ]),
    );
  });

  test("« Modifier » un jour à venir : mêmes choix que sur la page du jour", async () => {
    const day = await mountAt(DayView, `/jour/${FUTURE}`);
    await day.w.get("[data-testid=card-modify]").trigger("click");
    await flushPromises();
    const dayChoices = modifyLabels();
    expect(dayChoices.length).toBeGreaterThan(0);
    day.w.unmount();
    document.body.innerHTML = "";

    const { w } = await mountCal();
    const s = await openDay(w, FUTURE);
    (s!.querySelector("[data-testid=day-sheet-modify]") as HTMLButtonElement).click();
    await flushPromises();
    expect(modifyLabels()).toEqual(dayChoices);
  });
});
