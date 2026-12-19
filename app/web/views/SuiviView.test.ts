// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { releveEntry, type Repere } from "../../domain/reperes";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import SuiviView from "./SuiviView.vue";

/** Programme de 4 semaines depuis le lundi 2026-11-30 : lun Renfo, mer Marche, jeu Renfo. */
const bundle: Bundle = {
  ...bundleFixture,
  programme: {
    ...programmeFixture,
    start: "2026-11-30",
    schedule: programmeFixture.schedule.map((w) => ({
      ...w,
      days: {
        lun: { items: [{ seance: "renfo", main: true }] },
        mer: { items: [{ activity: "marche", label: "Marche", main: true }] },
        jeu: { items: [{ seance: "renfo", main: true }] },
      },
    })),
  },
};

const TODAY = "2026-12-02"; // mercredi, semaine 1

const pompes: Repere = {
  slug: "pompes",
  kind: "nombre",
  label: "Pompes",
  how: ["Après un échauffement."],
  paliers: [5, 10, 15],
  every: 1,
  order: 1,
};
const withTests: Bundle = { ...bundle, reperes: [pompes] };

const renfo = (date: string): JournalEntry =>
  ({
    kind: "seance",
    id: `s-${date}`,
    date,
    startedAt: `${date}T10:00:00.000Z`,
    seance: "renfo",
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
  }) as JournalEntry;

const velo = (date: string): JournalEntry => ({
  kind: "activity",
  id: `a-${date}`,
  date,
  activity: "velo",
  label: "Vélo",
  updatedAt: `${date}T18:00:00.000Z`,
});

/** Vendredi 20 novembre (vélo, hors programme) et lundi 30 (Renfo) faits. */
const JOURNAL = [velo("2026-11-20"), renfo("2026-11-30")];

async function mountCal(opts: { b?: Bundle; journal?: JournalEntry[]; path?: string } = {}) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({
    id: "current",
    bundle: opts.b ?? bundle,
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  const journal = opts.journal ?? JOURNAL;
  if (journal.length) await db.journal.bulkPut(journal);
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createMemoryHistory());
  await router.push(opts.path ?? "/suivi");
  await router.isReady();
  const w = mount(SuiviView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w, store, router };
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const cell = (w: VueWrapper, date: string) => w.get(`[data-testid="cal-${date}"]`);

beforeEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SuiviView", () => {
  test("titre « Progrès », premier niveau : pas de retour", async () => {
    const { w } = await mountCal();
    expect(w.get("h1").text()).toBe("Progrès");
    expect(w.find("[data-testid=back]").exists()).toBe(false);
  });

  test("ordre de la page : tuiles Programme et Tests, mois, Notes", async () => {
    const { w } = await mountCal({ b: withTests });
    const order = w
      .findAll(
        "[data-testid=programme-tile], [data-testid=tests-tile], [data-testid=cal-month], [data-testid=notes-row]",
      )
      .map((x) => x.attributes("data-testid"));
    expect(order).toEqual(["programme-tile", "tests-tile", "cal-month", "notes-row"]);
    expect(w.find("[data-testid=week-cap]").exists()).toBe(false);
    expect(w.find("[data-testid=legend]").exists()).toBe(false);
  });

  test("tuile Programme : semaine en cours, un tiret par semaine, mène à /programme", async () => {
    const { w, router } = await mountCal();
    const tile = w.get("[data-testid=programme-tile]");
    expect(norm(tile.text())).toBe("Programme 1 / 4semaines");
    expect(tile.findAll("[data-testid=tile-step]").map((x) => x.attributes("data-on"))).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);
    expect(tile.attributes("href")).toBe("/programme");
    await tile.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("programme"));
  });

  test("tuile Programme : absente sans programme ; « Terminé » après la fin", async () => {
    const sans = await mountCal({ b: { ...bundle, programme: null } });
    expect(sans.w.find("[data-testid=programme-tile]").exists()).toBe(false);
    sans.w.unmount();
    const fini = await mountCal({ b: bundleFixture });
    expect(fini.w.get("[data-testid=programme-tile]").text()).toContain("Terminé");
  });

  test("jours tenus du mois : ceux du mois affiché, pas du mois en cours", async () => {
    const { w } = await mountCal();
    expect(w.get("[data-testid=month-held]").text()).toBe("0 jour tenu"); // le 30 novembre est au mois d'avant
    await w.get("[data-testid=month-prev]").trigger("click");
    await vi.waitFor(() => expect(w.get("[data-testid=cal-month]").text()).toBe("Novembre 2026"));
    expect(w.get("[data-testid=month-held]").text()).toBe("2 jours tenus"); // le vélo du 20 et le 30
  });

  test("tuile Tests : le test de la semaine, sinon le nombre de tests ; absente sans test", async () => {
    const { w, router } = await mountCal({ b: withTests });
    const tile = w.get("[data-testid=tests-tile]");
    expect(tile.get("[data-testid=tile-main]").text()).toBe("Pompes");
    expect(tile.get("[data-testid=tile-sub]").text()).toBe("à faire cette semaine");
    await tile.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("tests"));
    w.unmount();
    const fait = await mountCal({
      b: withTests,
      journal: [
        ...JOURNAL,
        releveEntry({ repere: pompes, date: TODAY, value: 6, now: `${TODAY}T08:00:00.000Z` }),
      ],
    });
    expect(fait.w.get("[data-testid=tests-tile]").text()).not.toContain("cette semaine");
    fait.w.unmount();
    const sans = await mountCal();
    expect(sans.w.find("[data-testid=tests-tile]").exists()).toBe(false);
  });

  test("titre du mois à gauche, jours tenus, ‹ › groupés à droite", async () => {
    const { w } = await mountCal();
    const title = w.get("[data-testid=cal-month]").element.parentElement!;
    expect([...title.children].map((c) => c.getAttribute("data-testid"))).toEqual([
      "cal-month",
      "month-held",
    ]);
    expect([...title.parentElement!.children].map((c) => c.getAttribute("data-testid"))).toEqual([
      null,
      "month-prev",
      "month-next",
    ]);
    expect(w.get("[data-testid=cal-month]").classes()).toContain("truncate");
    expect(w.get("[data-testid=cal-month]").classes()).not.toContain("text-center");
  });

  test("grille du mois courant : une ligne par semaine, un seul titre, aujourd'hui aria-current=date", async () => {
    const { w } = await mountCal();
    // Décembre 2026 : du lundi 30 novembre au dimanche 3 janvier.
    const weeks = w.findAll("[data-testid=cal-week]");
    expect(weeks).toHaveLength(5);
    for (const wk of weeks) expect(wk.findAll("[data-testid^=cal-2]")).toHaveLength(7);
    expect(w.findAll("[data-testid=cal-month]").map((m) => m.text())).toEqual(["Décembre 2026"]);
    const current = w.findAll("[aria-current=date]");
    expect(current).toHaveLength(1);
    expect(current[0]!.attributes("data-testid")).toBe(`cal-${TODAY}`);
  });

  test("aujourd'hui en contour épais, jour voisin atténué, sans tuile", async () => {
    const { w } = await mountCal();
    expect(cell(w, "2026-12-03").classes()).toEqual(
      expect.arrayContaining(["bg-surface", "border-transparent"]),
    );
    expect(cell(w, "2026-12-03").text()).toBe("3");
    expect(cell(w, TODAY).classes()).toContain("border-foreground");
    expect(cell(w, "2026-11-30").attributes("data-outside")).toBe("true");
    const voisin = cell(w, "2027-01-02");
    expect(voisin.classes()).toContain("text-muted-foreground");
    expect(voisin.classes()).not.toContain("bg-surface");
  });

  test("‹ › : mois voisin dans l'URL (replace), bornés par la plage", async () => {
    const { w, router } = await mountCal();
    const replace = vi.spyOn(router, "replace");
    const push = vi.spyOn(router, "push");
    // Plage : du 16 novembre (vélo du 20) au 27 décembre (fin du programme).
    expect(w.get("[data-testid=month-next]").attributes("disabled")).toBeDefined();
    await w.get("[data-testid=month-prev]").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.query.mois).toBe("2026-11"));
    await flushPromises();
    expect(replace).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(w.get("[data-testid=cal-month]").text()).toBe("Novembre 2026");
    expect(w.get("[data-testid=month-prev]").attributes("disabled")).toBeDefined();
    expect(w.get("[data-testid=month-next]").attributes("disabled")).toBeUndefined();
    for (const id of ["month-prev", "month-next"])
      expect(w.get(`[data-testid=${id}]`).classes()).toContain("size-12");
  });

  test("libellé accessible : « Lundi 30 novembre, fait »", async () => {
    const { w } = await mountCal();
    expect(cell(w, "2026-11-30").attributes("aria-label")).toBe("Lundi 30 novembre, fait");
    expect(cell(w, "2026-12-03").attributes("aria-label")).toBe("Jeudi 3 décembre, prévu");
    expect(cell(w, "2026-12-01").attributes("aria-label")).toBe("Mardi 1 décembre, libre");
    expect(cell(w, TODAY).attributes("aria-label")).toBe("Mercredi 2 décembre, prévu, aujourd'hui");
  });

  test("jour tenu : tuile inversée ; prévu : tuile simple ; jamais « manqué »", async () => {
    const { w } = await mountCal();
    const done = cell(w, "2026-11-30");
    expect(done.attributes("data-mark")).toBe("done");
    expect(done.classes()).toContain("bg-select");
    const planned = cell(w, "2026-12-03");
    expect(planned.attributes("data-mark")).toBe("planned");
    expect(planned.classes()).not.toContain("bg-select");
    const none = cell(w, "2026-12-01");
    expect(none.attributes("data-mark")).toBe("none");
    expect(none.find("svg").exists()).toBe(false);
    expect(w.text()).not.toContain("manqué");
    w.unmount();
    // Vélo hors programme (novembre) : jour tenu, avec son icône.
    const nov = await mountCal({ path: "/suivi?mois=2026-11" });
    const velo = cell(nov.w, "2026-11-20");
    expect(velo.attributes("data-mark")).toBe("done");
    expect(velo.find("svg").exists()).toBe(true);
  });

  test("cellules ≥ 48 px de haut", async () => {
    const { w } = await mountCal();
    expect(cell(w, TODAY).classes()).toContain("min-h-14");
  });

  test("toucher un jour passé ouvre /jour/:date ; aujourd'hui ouvre l'accueil", async () => {
    const { w, router } = await mountCal();
    await cell(w, "2026-11-30").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/jour/2026-11-30"));
    await router.push("/suivi");
    await flushPromises();
    await cell(w, "2026-12-10").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/jour/2026-12-10"));
    await router.push("/suivi");
    await flushPromises();
    await cell(w, TODAY).trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
  });

  test("lien « Calendrier » retiré de la page", async () => {
    const { w } = await mountCal();
    expect(w.text()).not.toContain("Calendrier");
  });

  test("?mois=2026-11 (autre mois) : Novembre affiché", async () => {
    const { w } = await mountCal({ path: "/suivi?mois=2026-11" });
    expect(w.get("[data-testid=cal-month]").attributes("data-month")).toBe("2026-11");
    expect(w.find('[data-testid="cal-2026-11-20"]').exists()).toBe(true);
  });

  test("?mois absent de la plage : le mois courant", async () => {
    const { w } = await mountCal({ path: "/suivi?mois=2030-01" });
    expect(w.get("[data-testid=cal-month]").attributes("data-month")).toBe("2026-12");
  });

  test("retour arrière depuis un jour garde le mois affiché", async () => {
    const { w, router } = await mountCal({ path: "/suivi?mois=2026-11" });
    await cell(w, "2026-11-30").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/jour/2026-11-30"));
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.query.mois).toBe("2026-11"));
    await flushPromises();
    expect(w.get("[data-testid=cal-month]").text()).toBe("Novembre 2026");
  });

  test("aucun bouton plein sur la page", async () => {
    const { w } = await mountCal();
    expect(w.find('[data-variant="default"]').exists()).toBe(false);
  });
});

describe("SuiviView : prochain bilan", () => {
  const bilan = {
    slug: "bilan",
    title: "Bilan de forme",
    minutes: 20,
    phases: [{ title: "Tout", steps: [{ id: "t1", repere: "pompes", label: "" }] }],
  };
  const withBilan = {
    ...withTests,
    seances: [...withTests.seances, bilan],
    programme: {
      ...withTests.programme!,
      schedule: withTests.programme!.schedule.map((w) => ({
        ...w,
        days: { ...w.days, ven: { items: [{ seance: "bilan", main: true }] } },
      })),
    },
  } as unknown as Bundle;

  test("aucun test de la semaine : « Bilan », « vendredi 4 décembre »", async () => {
    const { w } = await mountCal({ b: withBilan });
    expect(norm(w.get("[data-testid=tests-tile]").text())).toBe("Tests Bilanvendredi 4 décembre");
  });

  test("sans bilan au programme : la tuile ne parle pas de bilan", async () => {
    const { w } = await mountCal({ b: withTests });
    expect(w.get("[data-testid=tests-tile]").text()).not.toContain("Bilan");
  });
});
