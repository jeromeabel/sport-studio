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
const seg = (w: VueWrapper, id: "mois" | "liste") => w.get(`[data-testid=seg-${id}]`);
const tapSeg = async (w: VueWrapper, id: "mois" | "liste") => {
  await seg(w, id).trigger("click");
  await flushPromises();
};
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

  test("bandeau programme : « objectif · semaine 1 sur 4 » mène à /programme", async () => {
    const { w, router } = await mountCal();
    const banner = w.get("[data-testid=programme-banner]");
    expect(norm(banner.text())).toContain("Régularité · semaine 1 sur 4");
    expect(banner.attributes("href")).toBe("/programme");
    await banner.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("programme"));
  });

  test("bandeau programme absent sans programme ou hors programme", async () => {
    const sans = await mountCal({ b: { ...bundle, programme: null } });
    expect(sans.w.find("[data-testid=programme-banner]").exists()).toBe(false);
    sans.w.unmount();
    // Programme de la fixture : fini le 29 novembre.
    const fini = await mountCal({ b: bundleFixture });
    expect(fini.w.find("[data-testid=programme-banner]").exists()).toBe(false);
  });

  test("grille : une ligne par semaine, titres de mois, aujourd'hui aria-current=date", async () => {
    const { w } = await mountCal();
    // Du lundi 16 novembre (vélo du 20) au dimanche 27 décembre (fin du programme).
    const weeks = w.findAll("[data-testid=cal-week]");
    expect(weeks).toHaveLength(6);
    for (const wk of weeks) expect(wk.findAll("[data-testid^=cal-2]")).toHaveLength(7);
    expect(w.findAll("[data-testid=cal-month]").map((m) => m.text())).toEqual([
      "Novembre",
      "Décembre",
    ]);
    const current = w.findAll("[aria-current=date]");
    expect(current).toHaveLength(1);
    expect(current[0]!.attributes("data-testid")).toBe(`cal-${TODAY}`);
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
    // Vélo hors programme : jour tenu → fait.
    const velo = cell(w, "2026-11-20").get("[data-mark]");
    expect(velo.attributes("data-mark")).toBe("done");
    expect(velo.find("svg").exists()).toBe(true);
    const planned = cell(w, "2026-12-03").get("[data-mark]");
    expect(planned.attributes("data-mark")).toBe("planned");
    expect(planned.classes()).not.toContain("bg-foreground");
    expect(planned.classes()).toContain("border-foreground");
    // Jour passé sans rien : aucune pastille visible, jamais « manqué ».
    const none = cell(w, "2026-12-01").get("[data-mark]");
    expect(none.attributes("data-mark")).toBe("none");
    expect(none.find("svg").exists()).toBe(false);
    expect(w.text()).not.toContain("manqué");
  });

  test("cellules ≥ 48 px de haut", async () => {
    const { w } = await mountCal();
    expect(cell(w, TODAY).classes()).toContain("min-h-12");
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

  test("‹ Accueil : retour nommé vers l'accueil", async () => {
    const { w, router } = await mountCal();
    const back = w.get("[data-testid=back]");
    expect(back.text()).toBe("Accueil");
    expect(back.attributes("href")).toBe("/");
    await back.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
  });

  test("à l'ouverture, le mois courant est amené en haut, son titre visible", async () => {
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    try {
      const { w } = await mountCal();
      expect(spy).toHaveBeenCalledWith({ block: "start" });
      const el = spy.mock.contexts[0] as HTMLElement;
      // Le titre du mois de la semaine courante : le dernier avant elle.
      const heads = w.findAll("[data-testid=cal-month], [data-current-week]").map((x) => x.element);
      const at = heads.findIndex((x) => x.hasAttribute("data-current-week"));
      const head = heads
        .slice(0, at)
        .findLast((x) => x.getAttribute("data-testid") === "cal-month");
      expect(el).toBe(head);
      expect(el.classList).toContain("scroll-mt-4");
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  test("?mois=2026-12 (mois courant) : la semaine en cours reste visible, pas le titre Décembre", async () => {
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    try {
      const { w } = await mountCal({ path: "/calendrier?mois=2026-12" });
      const el = spy.mock.contexts.at(-1) as HTMLElement;
      // Même cible que sans ?mois : le titre qui précède la semaine du lundi 30 novembre.
      expect(el).not.toBe(w.get("[data-month='2026-12']").element);
      const nodes = w.findAll("[data-testid=cal-month], [data-current-week]").map((x) => x.element);
      const at = nodes.findIndex((x) => x.hasAttribute("data-current-week"));
      expect(nodes[at]!.querySelector("[data-testid='cal-2026-11-30']")).not.toBeNull();
      expect(el).toBe(nodes.slice(0, at).at(-1));
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  test("?mois=2026-10 (autre mois) : le titre Octobre est amené en haut", async () => {
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    try {
      const { w } = await mountCal({
        path: "/calendrier?mois=2026-10",
        journal: [...JOURNAL, velo("2026-10-14")],
      });
      const head = w.get("[data-month='2026-10']");
      expect(head.attributes("data-testid")).toBe("cal-month");
      expect(spy).toHaveBeenCalledWith({ block: "start" });
      expect(spy.mock.contexts.at(-1)).toBe(head.element);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  test("?mois absent de la grille : comportement actuel (mois courant)", async () => {
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    try {
      const { w } = await mountCal({ path: "/calendrier?mois=2030-01" });
      const el = spy.mock.contexts.at(-1) as HTMLElement;
      expect(el.getAttribute("data-month")).toBe("2026-11");
      expect(w.exists()).toBe(true);
    } finally {
      delete (Element.prototype as Partial<Element>).scrollIntoView;
    }
  });

  test("choisir Liste puis rouvrir : Liste", async () => {
    const first = await mountCal();
    await tapSeg(first.w, "liste");
    expect(localStorage.getItem("calendrier-vue")).toBe("liste");
    first.w.unmount();
    const { w } = await mountCal();
    expect(seg(w, "liste").attributes("aria-pressed")).toBe("true");
    expect(w.find("[data-testid=cal-week]").exists()).toBe(false);
  });

  test("préférence Liste + ?mois : le mois demandé s'ouvre en Mois", async () => {
    localStorage.setItem("calendrier-vue", "liste");
    const { w } = await mountCal({ path: "/calendrier?mois=2026-10" });
    expect(seg(w, "mois").attributes("aria-pressed")).toBe("true");
    expect(w.find("[data-testid=cal-week]").exists()).toBe(true);
  });

  test("choisir Mois après Liste : rouvrir en Mois", async () => {
    localStorage.setItem("calendrier-vue", "liste");
    const { w } = await mountCal();
    expect(seg(w, "liste").attributes("aria-pressed")).toBe("true");
    await tapSeg(w, "mois");
    expect(w.find("[data-testid=cal-week]").exists()).toBe(true);
    expect(localStorage.getItem("calendrier-vue")).toBe("mois");
  });

  test("préférence corrompue → Mois", async () => {
    localStorage.setItem("calendrier-vue", "x");
    const { w, router } = await mountCal();
    expect(router.currentRoute.value.query.vue).toBeUndefined();
    expect(seg(w, "mois").attributes("aria-pressed")).toBe("true");
  });

  test("bascule Mois / Liste : aria-pressed, état en ?vue=liste", async () => {
    const { w, router } = await mountCal();
    const mois = () => seg(w, "mois");
    const liste = () => seg(w, "liste");
    expect(mois().attributes("aria-pressed")).toBe("true");
    expect(liste().attributes("aria-pressed")).toBe("false");
    await tapSeg(w, "liste");
    await vi.waitFor(() => expect(router.currentRoute.value.query.vue).toBe("liste"));
    expect(liste().attributes("aria-pressed")).toBe("true");
    expect(mois().attributes("aria-pressed")).toBe("false");
    expect(w.find("[data-testid=cal-week]").exists()).toBe(false);
    await tapSeg(w, "mois");
    await vi.waitFor(() => expect(router.currentRoute.value.query.vue).toBeUndefined());
    expect(w.find("[data-testid=cal-week]").exists()).toBe(true);
  });

  test("bascule de vue : ?mois est gardé", async () => {
    const { w, router } = await mountCal({ path: "/calendrier?mois=2026-12" });
    await tapSeg(w, "liste");
    await vi.waitFor(() => expect(router.currentRoute.value.query.vue).toBe("liste"));
    expect(router.currentRoute.value.query.mois).toBe("2026-12");
    await tapSeg(w, "mois");
    await vi.waitFor(() => expect(router.currentRoute.value.query.vue).toBeUndefined());
    expect(router.currentRoute.value.query.mois).toBe("2026-12");
  });

  test("retour arrière depuis un jour garde la vue Liste", async () => {
    const { w, router } = await mountCal({ path: "/calendrier?vue=liste" });
    expect(seg(w, "liste").attributes("aria-pressed")).toBe("true");
    await w.get('[data-testid="row-2026-11-30"]').trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe("/jour/2026-11-30"));
    router.back();
    await vi.waitFor(() => expect(router.currentRoute.value.query.vue).toBe("liste"));
    await flushPromises();
    expect(seg(w, "liste").attributes("aria-pressed")).toBe("true");
  });

  test("lignes de la liste : line-clamp-2 sans block", async () => {
    const { w } = await mountCal({ path: "/calendrier?vue=liste" });
    const spans = w.findAll("[data-testid^=list-] span.line-clamp-2");
    expect(spans.length).toBeGreaterThan(0);
    for (const s of spans) expect(s.classes()).not.toContain("block");
  });

  test("bascule Liste : sections Aujourd'hui, À venir, Fait ; jamais « manqué »", async () => {
    const { w, router } = await mountCal({ path: "/calendrier?vue=liste" });
    expect(w.findAll("h2").map((h) => h.text())).toEqual(["Aujourd'hui", "À venir", "Fait"]);
    const rows = (section: string) =>
      w
        .get(`[data-testid=list-${section}]`)
        .findAll("[data-testid=row-title]")
        .map((r) => norm(r.text()));
    expect(rows("upcoming")[0]).toBe("Jeu 3 · Renfo");
    expect(rows("today")).toEqual(["Mer 2 · Marche"]);
    // Du plus récent au plus ancien ; mardi 1 (rien) n'apparaît pas.
    expect(rows("done")).toEqual(["Lun 30 · Renfo", "Ven 20 · Vélo"]);
    expect(w.find('[data-testid="row-2026-12-01"]').exists()).toBe(false);
    expect(w.text()).not.toContain("manqué");
    await w.get(`[data-testid="row-${TODAY}"]`).trigger("click");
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

  test("ordre des sections : Aujourd'hui, À venir, Fait", async () => {
    const { w } = await mountCal({ path: "/calendrier?vue=liste" });
    const keys = w.findAll("section[data-testid^=list-]").map((s) => s.attributes("data-testid"));
    expect(keys).toEqual(["list-today", "list-upcoming", "list-done"]);
  });

  test("À venir : 7 lignes puis « Voir la suite » ; au clic, toutes", async () => {
    const b = joursBundle(["lun", "mer", "jeu", "ven", "sam"]);
    const { w } = await mountCal({ b, path: "/calendrier?vue=liste" });
    expect(upcomingRows(w)).toHaveLength(7);
    const btn = more(w);
    expect(btn.text()).toBe("Voir la suite");
    // Bouton à contour : jamais un second bouton plein.
    expect(btn.classes()).not.toContain("bg-primary");
    await btn.trigger("click");
    await vi.waitFor(() => expect(upcomingRows(w).length).toBeGreaterThan(7));
    expect(more(w).exists()).toBe(false);
  });

  test("« Voir la suite » s'écrit dans l'URL (?suite=1, replace) et se relit", async () => {
    const b = joursBundle(["lun", "mer", "jeu", "ven", "sam"]);
    const { w, router } = await mountCal({ b, path: "/calendrier?vue=liste" });
    const replace = vi.spyOn(router, "replace");
    await more(w).trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.query.suite).toBe("1"));
    expect(router.currentRoute.value.query.vue).toBe("liste");
    expect(replace).toHaveBeenCalled();
    const again = await mountCal({ b, path: "/calendrier?vue=liste&suite=1" });
    expect(upcomingRows(again.w).length).toBeGreaterThan(7);
    expect(more(again.w).exists()).toBe(false);
  });

  test("7 lignes exactement : pas de « Voir la suite »", async () => {
    const b = joursBundle(["lun", "mer", "jeu", "ven"]);
    const { w } = await mountCal({ b, path: "/calendrier?vue=liste" });
    expect(upcomingRows(w)).toHaveLength(7);
    expect(more(w).exists()).toBe(false);
  });

  test("titre de ligne et bandeau sans truncate", async () => {
    const { w } = await mountCal({ path: "/calendrier?vue=liste" });
    const titles = w.findAll("[data-testid=row-title]");
    expect(titles.length).toBeGreaterThan(0);
    for (const t of titles) {
      expect(t.classes()).not.toContain("truncate");
      expect(t.classes()).toContain("line-clamp-2");
    }
    expect(w.get("[data-testid=programme-banner]").html()).not.toContain("truncate");
  });
});
