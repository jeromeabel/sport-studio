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

  test("ordre de la page : cap, mois, grille, légende, Programme, Mes tests, Mes notes ; aucune liste", async () => {
    const { w } = await mountCal({ b: withTests });
    const order = w
      .findAll(
        "[data-testid=week-cap], [data-testid=cal-month], [data-testid=legend], [data-testid=programme-row], [data-testid=tests-row], [data-testid=notes-row]",
      )
      .map((x) => x.attributes("data-testid"));
    expect(order).toEqual([
      "week-cap",
      "cal-month",
      "legend",
      "programme-row",
      "tests-row",
      "notes-row",
    ]);
    expect(w.find("[data-testid=list-upcoming]").exists()).toBe(false);
    expect(w.find("[data-testid=list-done]").exists()).toBe(false);
    expect(w.find("[data-testid=held-line]").exists()).toBe(false);
  });

  test("rangée « Programme » : « Semaine 1 sur 4 · objectif », mène à /programme", async () => {
    const { w, router } = await mountCal();
    const banner = w.get("[data-testid=programme-row]");
    expect(norm(banner.text())).toContain("Programme");
    expect(norm(banner.text())).toContain("Semaine 1 sur 4 · Régularité");
    expect(banner.attributes("href")).toBe("/programme");
    expect(banner.html()).not.toContain("underline");
    await banner.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("programme"));
  });

  test("lien du programme : absent sans programme ; « Terminé » après la fin", async () => {
    const sans = await mountCal({ b: { ...bundle, programme: null } });
    expect(sans.w.find("[data-testid=programme-row]").exists()).toBe(false);
    sans.w.unmount();
    // Programme de la fixture : fini le 29 novembre. Lot 14d : le lien reste, il dit « Terminé ».
    const fini = await mountCal({ b: bundleFixture });
    expect(norm(fini.w.get("[data-testid=programme-row]").text())).toContain("Terminé");
  });

  test("cap de la semaine : jours tenus sur prévus, une barre par jour prévu", async () => {
    const { w } = await mountCal();
    const cap = w.get("[data-testid=week-cap]");
    const planned = cap.findAll("[data-testid=cap-segment]").length;
    expect(planned).toBeGreaterThan(1);
    expect(cap.get("[data-testid=cap-title]").text()).toBe(`1 jour tenu sur ${planned} prévus`);
    expect(cap.findAll("[data-held]")).toHaveLength(1);
    expect(cap.find("[data-testid=cap-extra]").exists()).toBe(false);
  });

  test("jours tenus du mois : ceux du mois affiché, pas du mois en cours", async () => {
    const { w } = await mountCal();
    expect(w.get("[data-testid=month-held]").text()).toBe("0 jour tenu"); // le 30 novembre est au mois d'avant
    await w.get("[data-testid=month-prev]").trigger("click");
    await vi.waitFor(() => expect(w.get("[data-testid=cal-month]").text()).toBe("Novembre 2026"));
    expect(w.get("[data-testid=month-held]").text()).toBe("2 jours tenus"); // le vélo du 20 et le 30
    // Le cap reste celui de la semaine d'aujourd'hui.
    expect(w.get("[data-testid=cap-title]").text()).toContain("1 jour tenu sur");
  });

  test("rangée « Mes tests » : « Cette semaine : <test> » s'il y en a un, sinon sans ligne", async () => {
    const { w, router } = await mountCal({ b: withTests });
    const row = w.get("[data-testid=tests-row]");
    expect(norm(row.text())).toBe("Mes testsCette semaine : Pompes");
    expect(row.attributes("href")).toBe("/suivi/tests");
    await row.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("tests"));
    w.unmount();
    const fait = await mountCal({
      b: withTests,
      journal: [
        ...JOURNAL,
        releveEntry({ repere: pompes, date: TODAY, value: 6, now: `${TODAY}T08:00:00.000Z` }),
      ],
    });
    expect(norm(fait.w.get("[data-testid=tests-row]").text())).toBe("Mes tests");
    fait.w.unmount();
    const sans = await mountCal();
    expect(sans.w.find("[data-testid=tests-row]").exists()).toBe(false);
  });

  test("cap sans programme : jours tenus seuls, sans barre ; absent à zéro", async () => {
    const sans = { ...bundle, programme: null };
    const { w } = await mountCal({ b: sans });
    expect(w.get("[data-testid=cap-title]").text()).toBe("1 jour tenu");
    expect(w.findAll("[data-testid=cap-segment]")).toHaveLength(0);
    w.unmount();
    const vide = await mountCal({ b: sans, journal: [] });
    expect(vide.w.find("[data-testid=week-cap]").exists()).toBe(false);
  });

  test("autre mois : ni liste ni cap du mois, la semaine reste celle d'aujourd'hui", async () => {
    const { w } = await mountCal({ path: "/suivi?mois=2026-11" });
    expect(w.find("[data-testid=list-upcoming]").exists()).toBe(false);
    expect(w.find("[data-testid=list-done]").exists()).toBe(false);
    expect(w.find("[data-testid=week-cap]").exists()).toBe(true);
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

  test("cellules aux codes de la bande : tuile, deux chiffres, aujourd'hui inversé, voisin atténué", async () => {
    const { w } = await mountCal();
    expect(cell(w, "2026-12-03").classes()).toEqual(
      expect.arrayContaining(["rounded-2xl", "bg-surface"]),
    );
    expect(cell(w, "2026-12-03").text()).toContain("03");
    expect(cell(w, TODAY).classes()).toContain("bg-select");
    const voisin = cell(w, "2026-11-30");
    expect(voisin.attributes("data-outside")).toBe("true");
    expect(voisin.classes()).not.toContain("bg-surface");
    expect(voisin.classes()).toContain("text-muted-foreground");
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

  test("jour fait : pastille pleine ; prévu : contour", async () => {
    const { w } = await mountCal();
    const done = cell(w, "2026-11-30").get("[data-mark]");
    expect(done.attributes("data-mark")).toBe("done");
    expect(done.classes()).toContain("bg-foreground");
    // Séance sans type : rond vide, pas d'icône neutre.
    expect(done.find("svg").exists()).toBe(false);
    const planned = cell(w, "2026-12-03").get("[data-mark]");
    expect(planned.attributes("data-mark")).toBe("planned");
    expect(planned.classes()).not.toContain("bg-foreground");
    expect(planned.classes()).toContain("border-foreground");
    // Jour passé sans rien : aucune pastille visible, jamais « manqué ».
    const none = cell(w, "2026-12-01").get("[data-mark]");
    expect(none.attributes("data-mark")).toBe("none");
    expect(none.find("svg").exists()).toBe(false);
    expect(w.text()).not.toContain("manqué");
    w.unmount();
    // Vélo hors programme (novembre) : jour tenu → fait.
    const nov = await mountCal({ path: "/suivi?mois=2026-11" });
    const velo = cell(nov.w, "2026-11-20").get("[data-mark]");
    expect(velo.attributes("data-mark")).toBe("done");
    expect(velo.find("svg").exists()).toBe(true);
  });

  test("cellules ≥ 48 px de haut", async () => {
    const { w } = await mountCal();
    expect(cell(w, TODAY).classes()).toContain("min-h-16");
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

  test("légende : fait, prévu, pas ce jour-là (contour tireté)", async () => {
    const { w } = await mountCal();
    const legend = w.get("[data-testid=legend]");
    expect(norm(legend.text())).toBe("fait prévu pas ce jour-là");
    const marks = legend.findAll("[data-mark]");
    expect(marks.map((m) => m.attributes("data-mark"))).toEqual(["done", "planned", "dropped"]);
    expect(marks[0]!.classes()).toContain("bg-foreground");
    expect(marks[1]!.classes()).toContain("border-foreground");
    expect(marks[2]!.classes()).toContain("border-dashed");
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

  test("la rangée Programme sans truncate", async () => {
    const { w } = await mountCal();
    expect(w.get("[data-testid=programme-row]").html()).not.toContain("truncate");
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

  test("aucun test de la semaine : « Prochain bilan : vendredi 4 décembre »", async () => {
    const { w } = await mountCal({ b: withBilan });
    expect(norm(w.get("[data-testid=tests-row]").text())).toBe(
      "Mes testsProchain bilan : vendredi 4 décembre",
    );
  });

  test("sans bilan au programme : la rangée reste sans ligne", async () => {
    const { w } = await mountCal({ b: withTests });
    expect(norm(w.get("[data-testid=tests-row]").text())).not.toContain("Prochain bilan");
  });
});
