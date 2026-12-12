// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import CalendarView from "./CalendarView.vue";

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
  await router.push(opts.path ?? "/calendrier");
  await router.isReady();
  const w = mount(CalendarView, { global: { plugins: [router] }, attachTo: document.body });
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

describe("CalendarView", () => {
  test("titre « Calendrier »", async () => {
    const { w } = await mountCal();
    expect(w.get("h1").text()).toBe("Calendrier");
  });

  // Lot 14d : plus de bascule Mois / Liste ni de vue mémorisée, une seule page.
  test("une seule page : pas de bascule Mois / Liste, `?vue=liste` sans effet", async () => {
    localStorage.setItem("calendrier-vue", "liste");
    const { w } = await mountCal({ path: "/calendrier?vue=liste" });
    expect(w.find("[data-testid=seg-mois]").exists()).toBe(false);
    expect(w.find("[data-testid=seg-liste]").exists()).toBe(false);
    expect(w.findAll("[data-testid=cal-week]").length).toBeGreaterThan(0);
    expect(w.find("[data-testid=list-upcoming]").exists()).toBe(true);
  });

  test("ordre de la page : cap, mois, grille, légende, À venir, Fait, programme", async () => {
    const { w } = await mountCal();
    const order = w
      .findAll(
        "[data-testid=week-cap], [data-testid=cal-month], [data-testid=legend], [data-testid=list-upcoming], [data-testid=list-done], [data-testid=held-line], [data-testid=programme-banner]",
      )
      .map((x) => x.attributes("data-testid"));
    expect(order).toEqual([
      "week-cap",
      "cal-month",
      "legend",
      "list-upcoming",
      "list-done",
      "programme-banner",
    ]);
  });

  test("programme en bas : « Voir le programme », « Semaine 1 sur 4 · objectif », mène à /programme", async () => {
    const { w, router } = await mountCal();
    const banner = w.get("[data-testid=programme-banner]");
    expect(norm(banner.text())).toContain("Voir le programme");
    expect(norm(banner.text())).toContain("Semaine 1 sur 4 · Régularité");
    expect(banner.attributes("href")).toBe("/programme");
    expect(banner.html()).not.toContain("underline");
    await banner.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("programme"));
  });

  test("lien du programme : absent sans programme ; « Terminé » après la fin", async () => {
    const sans = await mountCal({ b: { ...bundle, programme: null } });
    expect(sans.w.find("[data-testid=programme-banner]").exists()).toBe(false);
    sans.w.unmount();
    // Programme de la fixture : fini le 29 novembre. Lot 14d : le lien reste, il dit « Terminé ».
    const fini = await mountCal({ b: bundleFixture });
    expect(norm(fini.w.get("[data-testid=programme-banner]").text())).toContain("Terminé");
  });

  test("cap de la semaine : jours tenus sur prévus, mois en second ; pas de ligne en double", async () => {
    const { w } = await mountCal();
    const cap = w.get("[data-testid=week-cap]");
    const planned = cap.findAll("[data-testid=cap-segment]").length;
    expect(planned).toBeGreaterThan(1);
    expect(cap.get("[data-testid=cap-title]").text()).toBe(`1 jour tenu sur ${planned} prévus`);
    expect(cap.findAll("[data-held]")).toHaveLength(1);
    expect(cap.get("[data-testid=cap-month]").text()).toBe("Décembre : 0 jour tenu");
    expect(cap.find("[data-testid=cap-extra]").exists()).toBe(false);
    expect(w.find("[data-testid=held-line]").exists()).toBe(false);
  });

  test("cap : rien sans programme, la régularité reste en texte ; absente à zéro", async () => {
    const sans = { ...bundle, programme: null };
    const { w } = await mountCal({ b: sans });
    expect(w.find("[data-testid=week-cap]").exists()).toBe(false);
    expect(w.get("[data-testid=held-line]").text()).toBe(
      "1 jour tenu cette semaine · 0 en décembre",
    );
    w.unmount();
    const vide = await mountCal({ b: sans, journal: [] });
    expect(vide.w.find("[data-testid=held-line]").exists()).toBe(false);
  });

  test("autre mois : « À venir », « Fait » et la régularité suivent le mois affiché", async () => {
    const { w } = await mountCal({ path: "/calendrier?mois=2026-11" });
    expect(w.find("[data-testid=list-upcoming]").exists()).toBe(false);
    const done = w.get("[data-testid=list-done]");
    expect(done.findAll("[data-testid^=row-2026-11]").length).toBeGreaterThan(0);
    expect(done.findAll("[data-testid^=row-2026-12]")).toHaveLength(0);
    expect(w.get("[data-testid=held-line]").text()).toMatch(/^\d+ jours? tenus? en novembre$/);
  });

  test("titre du mois à gauche, ‹ › groupés à droite ; même graisse pour « À venir » et « Fait »", async () => {
    const { w } = await mountCal();
    const head = w.get("[data-testid=cal-month]").element.parentElement!;
    expect([...head.children].map((c) => c.getAttribute("data-testid"))).toEqual([
      "cal-month",
      "month-prev",
      "month-next",
    ]);
    expect(w.get("[data-testid=cal-month]").classes()).not.toContain("text-center");
    for (const t of w.findAll("[data-testid=row-title]"))
      expect(t.classes()).toContain("font-semibold");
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
    const nov = await mountCal({ path: "/calendrier?mois=2026-11" });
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
    await router.push("/calendrier");
    await flushPromises();
    await cell(w, "2026-12-10").trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/jour/2026-12-10"));
    await router.push("/calendrier");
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

  test("retour : place toujours tenue, nommé vers l'accueil", async () => {
    const { w, router } = await mountCal();
    const back = w.get("[data-testid=back]");
    expect(back.text()).toBe("Accueil");
    expect(back.attributes("href")).toBe("/");
    await back.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
  });

  test("?mois=2026-11 (autre mois) : Novembre affiché", async () => {
    const { w } = await mountCal({ path: "/calendrier?mois=2026-11" });
    expect(w.get("[data-testid=cal-month]").attributes("data-month")).toBe("2026-11");
    expect(w.find('[data-testid="cal-2026-11-20"]').exists()).toBe(true);
  });

  test("?mois absent de la plage : le mois courant", async () => {
    const { w } = await mountCal({ path: "/calendrier?mois=2030-01" });
    expect(w.get("[data-testid=cal-month]").attributes("data-month")).toBe("2026-12");
  });

  test("retour arrière depuis un jour garde le mois affiché", async () => {
    const { w, router } = await mountCal({ path: "/calendrier?mois=2026-11" });
    await w.get('[data-testid="row-2026-11-30"]').trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/jour/2026-11-30"));
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.query.mois).toBe("2026-11"));
    await flushPromises();
    expect(w.get("[data-testid=cal-month]").text()).toBe("Novembre 2026");
  });

  test("lignes de la liste : line-clamp-2 sans block", async () => {
    const { w } = await mountCal();
    const spans = w.findAll("[data-testid^=list-] span.line-clamp-2");
    expect(spans.length).toBeGreaterThan(0);
    for (const s of spans) expect(s.classes()).not.toContain("block");
  });

  test("sections À venir puis Fait ; aujourd'hui dans la grille ; jamais « manqué »", async () => {
    const { w, router } = await mountCal();
    expect(w.findAll("section[data-testid^=list-] h2").map((h) => h.text())).toEqual([
      "À venir",
      "Fait",
    ]);
    const rows = (section: string) =>
      w
        .get(`[data-testid=list-${section}]`)
        .findAll("[data-testid=row-title]")
        .map((r) => norm(r.text()));
    expect(rows("upcoming")[0]).toBe("Jeu 3 · Renfo");
    // Lot 14d : plus de section « Aujourd'hui » dans la liste, le jour est dans la grille.
    expect(w.find("[data-testid=list-today]").exists()).toBe(false);
    // Du plus récent au plus ancien ; mardi 1 (rien) n'apparaît pas.
    expect(rows("done")).toEqual(["Lun 30 · Renfo", "Ven 20 · Vélo"]);
    expect(w.find('[data-testid="row-2026-12-01"]').exists()).toBe(false);
    expect(w.text()).not.toContain("manqué");
    await cell(w, TODAY).trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
  });

  /** Renfo les jours donnés, chaque semaine : sur les 13 jours de la liste, de quoi remplir « À venir ». */
  const joursBundle = (days: ("lun" | "mar" | "mer" | "jeu" | "ven" | "sam")[]): Bundle => ({
    ...bundle,
    programme: {
      ...programmeFixture,
      start: "2026-11-30",
      schedule: programmeFixture.schedule.map((w) => ({
        ...w,
        days: Object.fromEntries(
          days.map((d) => [d, { items: [{ seance: "renfo", main: true }] }]),
        ),
      })),
    },
  });
  const upcomingRows = (w: VueWrapper) =>
    w.get("[data-testid=list-upcoming]").findAll("[data-testid=row-title]");
  const more = (w: VueWrapper) => w.find("[data-testid=list-more]");

  test("ordre des sections : À venir, Fait", async () => {
    const { w } = await mountCal();
    const keys = w.findAll("section[data-testid^=list-]").map((s) => s.attributes("data-testid"));
    expect(keys).toEqual(["list-upcoming", "list-done"]);
  });

  test("À venir : 7 lignes puis « Voir la suite » ; au clic, toutes", async () => {
    const b = joursBundle(["lun", "mer", "jeu", "ven", "sam"]);
    const { w } = await mountCal({ b });
    expect(upcomingRows(w)).toHaveLength(7);
    const btn = more(w);
    expect(btn.text()).toBe("Voir la suite");
    // Bouton à contour : jamais un second bouton plein.
    expect(btn.classes()).not.toContain("bg-primary");
    await btn.trigger("click");
    await vi.waitFor(() => expect(upcomingRows(w).length).toBeGreaterThan(7));
    expect(more(w).exists()).toBe(false);
  });

  test("« Voir la suite » s'écrit dans l'URL (?suite=1, replace) et se relit ; ?mois est gardé", async () => {
    const b = joursBundle(["lun", "mer", "jeu", "ven", "sam"]);
    const { w, router } = await mountCal({ b, path: "/calendrier?mois=2026-12" });
    const replace = vi.spyOn(router, "replace");
    await more(w).trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.query.suite).toBe("1"));
    expect(router.currentRoute.value.query.mois).toBe("2026-12");
    expect(replace).toHaveBeenCalled();
    const again = await mountCal({ b, path: "/calendrier?suite=1" });
    expect(upcomingRows(again.w).length).toBeGreaterThan(7);
    expect(more(again.w).exists()).toBe(false);
  });

  test("7 lignes exactement : pas de « Voir la suite »", async () => {
    const b = joursBundle(["lun", "mer", "jeu", "ven"]);
    const { w } = await mountCal({ b });
    expect(upcomingRows(w)).toHaveLength(7);
    expect(more(w).exists()).toBe(false);
  });

  test("aucun bouton plein sur la page", async () => {
    const { w } = await mountCal();
    expect(w.find('[data-variant="default"]').exists()).toBe(false);
  });

  test("titre de ligne et lien du programme sans truncate", async () => {
    const { w } = await mountCal();
    const titles = w.findAll("[data-testid=row-title]");
    expect(titles.length).toBeGreaterThan(0);
    for (const t of titles) {
      expect(t.classes()).not.toContain("truncate");
      expect(t.classes()).toContain("line-clamp-2");
    }
    expect(w.get("[data-testid=programme-banner]").html()).not.toContain("truncate");
  });
});
