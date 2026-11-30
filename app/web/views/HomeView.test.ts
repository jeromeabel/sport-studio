// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import { HEALTH_LINE } from "../../domain/imprevu";
import { imprevuId, type JournalEntry } from "../../domain/journal";
import type { PlayerState } from "../../domain/player";
import type { DayPlan } from "../../domain/schema";
import { bundleFixture, programmeFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import HomeView from "./HomeView.vue";

type Days = Partial<Record<"lun" | "mar" | "mer" | "jeu" | "ven" | "sam" | "dim", DayPlan>>;

/** Fixture + séance « kit » (élastique, chaise) + jours choisis par le test. */
function bundleWith(days?: Days): Bundle {
  const schedule = programmeFixture.schedule.map((w) => ({ ...w, days: days ?? w.days }));
  return {
    ...bundleFixture,
    exos: [
      ...bundleFixture.exos,
      {
        slug: "assis",
        name: "Assis",
        type: "renfo",
        zones: [],
        equipment: ["chaise"],
        cues: [],
        postures: [],
      },
    ],
    seances: [
      ...bundleFixture.seances,
      {
        slug: "kit",
        title: "Kit",
        phases: [
          {
            title: "Corps",
            steps: [
              { id: "t", slug: "elastique-tirage", label: "Tirage" },
              { id: "a", slug: "assis", label: "Assis" },
            ],
          },
        ],
      },
      { slug: "rapide", title: "Pause bureau", quick: true, phases: [] },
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
  session?: { stepIndex: number; startedAt: number; finished?: boolean };
}) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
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
    const { buildPlan } = await import("../../domain/player");
    const plan = buildPlan({
      bundle: b,
      seance: "mixte",
      day: "mar",
      week: 1,
      adjustments: [],
    });
    await db.session.put({
      id: "current",
      seance: "mixte",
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
  w.findAll("button, a").filter((b) => b.text().includes(label));
const primaries = (w: VueWrapper) => w.findAll("[data-size=primary-action]");

/** Feuille Imprévu : rendue dans `body` (portail). */
const sheetButton = (t: string) =>
  [...document.querySelectorAll("[data-testid=imprevu-sheet] button")].find(
    (b) => b.textContent?.trim() === t,
  ) as HTMLElement | undefined;
const tapSheet = async (t: string) => {
  sheetButton(t)!.click();
  await flushPromises();
};

/** Bundle par défaut + une séance légère « Douce ». */
function withLight(): Bundle {
  const b = bundleWith();
  return {
    ...b,
    seances: [
      ...b.seances,
      {
        slug: "douce",
        title: "Douce",
        light: true,
        phases: [{ title: "Corps", steps: [{ id: "p", slug: "pompe", label: "Pompes" }] }],
      },
    ],
  };
}

const seanceEntry = (date: string, seance = "renfo"): JournalEntry => ({
  kind: "seance",
  id: `s-${date}`,
  date,
  startedAt: `${date}T10:00:00.000Z`,
  seance,
  durationSec: 600,
  pain: 2,
  note: "",
  steps: [],
});

describe("HomeView", () => {
  test("version du build en bas, avec ou sans bundle", async () => {
    for (const bundle of [undefined, null]) {
      const { w } = await mountHome({ today: "2026-11-23", bundle });
      expect(w.text()).toMatch(/Version \S+ · \d{4}-\d{2}-\d{2}/);
    }
  });

  test("semaine 4/4 et Commencer sur la séance du jour", async () => {
    const { w } = await mountHome({ today: "2026-11-23" });
    expect(w.text()).toContain("semaine 4/4");
    expect(w.text()).toContain("Aujourd'hui");
    expect(w.text()).toContain("Renfo");
    expect(buttons(w, "Commencer")).toHaveLength(1);
    expect(primaries(w)).toHaveLength(1);
    expect(primaries(w)[0]!.text()).toBe("Commencer");
  });

  test("séance finie non enregistrée : « Séance à enregistrer » remplace l'action du jour", async () => {
    const startedAt = new Date("2026-11-23T08:00:00").getTime();
    const { w, router } = await mountHome({
      today: "2026-11-23",
      session: { stepIndex: 1, startedAt, finished: true },
    });
    expect(w.find("[data-testid=session]").exists()).toBe(false);
    expect(buttons(w, "Reprendre")).toHaveLength(0);
    const card = w.get("[data-testid=unsaved]");
    expect(card.text()).toContain("Séance à enregistrer");
    expect(primaries(w)).toHaveLength(1);
    expect(primaries(w)[0]!.text()).toBe("Enregistrer");
    await primaries(w)[0]!.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
  });

  test("fin du plan atteinte sans « Terminer » : traitée comme finie, pas « Reprendre »", async () => {
    const startedAt = new Date("2026-11-23T08:00:00").getTime();
    const { w } = await mountHome({
      today: "2026-11-23",
      session: { stepIndex: 4, startedAt }, // plan « mixte » du mardi : 4 étapes
    });
    expect(w.find("[data-testid=session]").exists()).toBe(false);
    expect(w.get("[data-testid=unsaved]").text()).toContain("Séance à enregistrer");
    expect(w.text()).not.toContain("Reprendre");
    await buttons(w, "Commencer")[0]!.trigger("click");
    await flushPromises();
    expect(document.body.textContent).toContain("n'est pas enregistrée. L'abandonner ?");
    w.unmount();
  });

  test("séance finie non enregistrée : Commencer demande confirmation, rien n'est perdu avant", async () => {
    const startedAt = new Date("2026-11-23T08:00:00").getTime();
    const { w, router, db } = await mountHome({
      today: "2026-11-23",
      session: { stepIndex: 1, startedAt, finished: true },
    });
    await buttons(w, "Commencer")[0]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("home");
    expect(document.body.textContent).toContain("n'est pas enregistrée. L'abandonner ?");
    expect(await db.session.get("current")).toMatchObject({ state: { finished: true } });
    (document.querySelector("[data-testid=confirm-replace]") as HTMLButtonElement).click();
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
    expect(await db.session.get("current")).toMatchObject({
      seance: "renfo",
      state: { finished: false, stepIndex: 0 },
    });
  });

  test("Commencer crée la séance en cours et ouvre le lecteur", async () => {
    const { w, router, store, db } = await mountHome({ today: "2026-11-23" });
    await buttons(w, "Commencer")[0]!.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
    expect(router.currentRoute.value.params.slug).toBe("renfo");
    const row = await db.session.get("current");
    expect(row).toMatchObject({ seance: "renfo", date: "2026-11-23", week: 4 });
    expect(row!.plan.length).toBeGreaterThan(0);
    expect(store.session?.seance).toBe("renfo");
  });

  test("activité du jour : Fait ajoute une entrée", async () => {
    const { w, store } = await mountHome({ today: "2026-11-04" });
    await buttons(w, "Fait")[0]!.trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    expect(store.journal[0]).toMatchObject({
      kind: "activity",
      activity: "marche",
      date: "2026-11-04",
    });
    const done = buttons(w, "Fait ✓")[0]!;
    expect(done.attributes("aria-pressed")).toBe("true");
  });

  test("activité : second tap sur « Fait ✓ » retire l'entrée", async () => {
    const { w, store } = await mountHome({ today: "2026-11-04" });
    await buttons(w, "Fait")[0]!.trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(1));
    await flushPromises();
    await buttons(w, "Fait ✓")[0]!.trigger("click");
    await vi.waitFor(() => expect(store.journal).toHaveLength(0));
    await flushPromises();
    expect(buttons(w, "Fait ✓")).toHaveLength(0);
  });

  test("avant le début : « commence le 02/11 », aucun jour manqué", async () => {
    const { w } = await mountHome({ today: "2026-10-28" });
    expect(w.text()).toContain("commence le 02/11");
    expect(w.text()).toContain("semaine 1/4");
    expect(w.text()).not.toContain("manqué");
    expect(buttons(w, "Commencer")).toHaveLength(0); // mercredi : activité
  });

  test("avant le début : Commencer permis un jour de séance", async () => {
    const { w } = await mountHome({
      today: "2026-10-26",
      bundle: bundleWith({ lun: { items: [{ seance: "renfo", main: true }] } }),
    });
    expect(buttons(w, "Commencer")).toHaveLength(1);
  });

  test("après la fin : programme terminé", async () => {
    const { w } = await mountHome({ today: "2026-12-14" });
    expect(w.text()).toContain("programme terminé");
  });

  test("sans programme : toutes les séances listées, pas de bandeau semaine", async () => {
    const { w } = await mountHome({
      today: "2026-11-23",
      bundle: { ...bundleWith(), programme: null },
    });
    expect(w.text()).not.toContain("semaine ");
    expect(w.find("[data-testid=week-strip]").exists()).toBe(false);
    const all = w.get("[data-testid=all-seances]");
    expect(all.text()).toContain("Renfo");
    expect(all.text()).toContain("Mixte");
    expect(w.text()).toContain("Pause bureau");
  });

  test("sans bundle : invitation à importer", async () => {
    const { w, router } = await mountHome({ today: "2026-11-23", bundle: null });
    expect(w.text()).toContain("Aucune séance pour l'instant.");
    expect(w.text()).toContain("bundle.zip");
    expect(primaries(w)).toHaveLength(1);
    await primaries(w)[0]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("data");
  });

  test("séance en cours : Reprendre est la seule action principale, Abandonner demande confirmation", async () => {
    const { w, store, db } = await mountHome({
      today: "2026-11-23",
      session: { stepIndex: 3, startedAt: new Date(2026, 10, 22, 10).getTime() },
    });
    expect(w.text()).toContain("Mixte");
    expect(w.text()).toContain("étape 4/");
    expect(w.text()).toContain("commencée hier");
    expect(primaries(w)).toHaveLength(1);
    expect(primaries(w)[0]!.text()).toBe("Reprendre");

    await buttons(w, "Abandonner")[0]!.trigger("click");
    await flushPromises();
    expect(w.text()).toContain("Abandonner cette séance ? Rien ne sera enregistré.");
    expect(store.session).not.toBeNull();

    await w.get("[data-testid=confirm-discard]").trigger("click");
    await vi.waitFor(() => expect(store.session).toBeNull());
    await flushPromises();
    expect(await db.session.get("current")).toBeUndefined();
    expect(buttons(w, "Reprendre")).toHaveLength(0);
  });

  test("jour changé appli ouverte : la sélection suit le nouvel aujourd'hui, Commencer revient", async () => {
    // Dimanche 22 (repos) → lundi 23 (séance « renfo »).
    const { w, store } = await mountHome({ today: "2026-11-22" });
    expect(buttons(w, "Commencer")).toHaveLength(0);
    appDeps.today = () => "2026-11-23";
    await store.refreshToday();
    await flushPromises();
    expect(w.get("[data-testid=day] h2").text()).toBe("Aujourd'hui");
    expect(buttons(w, "Commencer")).toHaveLength(1);
  });

  test("sélectionner un autre jour montre ses éléments sans « Commencer »", async () => {
    const { w, router } = await mountHome({ today: "2026-11-04" });
    const lun = w.get("[data-testid=day-lun]");
    expect(w.get("[data-testid=day-mer]").attributes("aria-pressed")).toBe("true");
    await lun.trigger("click");
    expect(lun.attributes("aria-pressed")).toBe("true");
    expect(w.text()).toContain("Lundi 2");
    expect(w.text()).toContain("Renfo");
    expect(buttons(w, "Commencer")).toHaveLength(0);
    expect(primaries(w)).toHaveLength(0);
    await buttons(w, "Voir la séance")[0]!.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("seance");
    expect(router.currentRoute.value.query.day).toBe("lun");
  });

  test("jour de repos", async () => {
    const { w } = await mountHome({ today: "2026-11-24" });
    expect(w.text()).toContain("Repos.");
  });

  test("manqué : texte accessible présent, aucune classe de couleur d'alerte", async () => {
    const { w } = await mountHome({ today: "2026-11-04" });
    const lun = w.get("[data-testid=day-lun]");
    expect(lun.text()).toContain("pas fait");
    expect(w.text()).not.toContain("manqué");
    expect(lun.html()).not.toMatch(/destructive|red|rose|orange/);
  });

  test("jour tenu : « Faite ✓ » et « Refaire »", async () => {
    const { w } = await mountHome({
      today: "2026-11-02",
      journal: [seanceEntry("2026-11-02")],
    });
    expect(w.get("[data-testid=day-lun]").text()).toContain("tenu");
    expect(buttons(w, "Faite ✓")).toHaveLength(1);
    expect(buttons(w, "Commencer")).toHaveLength(0);
    expect(buttons(w, "Refaire")).toHaveLength(1);
  });

  test("note du jour sur une ligne", async () => {
    const { w } = await mountHome({
      today: "2026-11-02",
      bundle: bundleWith({
        lun: { note: "Jambes lourdes ? Léger.", items: [{ seance: "renfo", main: true }] },
      }),
    });
    expect(w.text()).toContain("Jambes lourdes ? Léger.");
  });

  test("À prévoir : séance du jour avec élastique et chaise", async () => {
    const { w } = await mountHome({
      today: "2026-11-02",
      bundle: bundleWith({ lun: { items: [{ seance: "kit", main: true }] } }),
    });
    expect(w.get("[data-testid=kit]").text()).toContain("À prévoir : élastique, chaise");
  });

  test("À prévoir : footing → chaussures ; karaté → aucune ligne", async () => {
    const foot = await mountHome({
      today: "2026-11-02",
      bundle: bundleWith({
        lun: { items: [{ activity: "footing", label: "Footing", main: true }] },
      }),
    });
    expect(foot.w.get("[data-testid=kit]").text()).toContain("chaussures de jogging");
    const karate = await mountHome({
      today: "2026-11-02",
      bundle: bundleWith({ lun: { items: [{ activity: "karate", label: "Karaté", main: true }] } }),
    });
    expect(karate.w.find("[data-testid=kit]").exists()).toBe(false);
  });

  test("séance sans matériel ni lieu : aucune ligne « À prévoir »", async () => {
    const { w } = await mountHome({ today: "2026-11-02" });
    expect(w.find("[data-testid=kit]").exists()).toBe(false);
  });

  test("plan vide : pas de Commencer", async () => {
    const { w } = await mountHome({
      today: "2026-11-02",
      bundle: bundleWith({ lun: { items: [{ seance: "tout-en-pause", main: true }] } }),
    });
    expect(w.text()).toContain("Aucune étape aujourd'hui.");
    expect(buttons(w, "Commencer")).toHaveLength(0);
  });

  test("accès rapide et derniers jours", async () => {
    const { w } = await mountHome({
      today: "2026-11-04",
      journal: [
        seanceEntry("2026-11-01"),
        seanceEntry("2026-11-02"),
        seanceEntry("2026-11-03"),
        seanceEntry("2026-11-04"),
      ],
    });
    expect(w.get("[data-testid=quick]").text()).toContain("Pause bureau");
    const recent = w.get("[data-testid=recent]");
    expect(recent.findAll("li")).toHaveLength(3);
    expect(recent.text()).toContain("04/11");
    expect(recent.text()).not.toContain("01/11");
    expect(recent.text()).toContain("Tout le journal");
  });

  test("une seule action principale : séance déjà faite", async () => {
    const { w } = await mountHome({ today: "2026-11-02", journal: [seanceEntry("2026-11-02")] });
    expect(primaries(w)).toHaveLength(1);
  });

  test("une seule action principale : activité du jour, avant et après Fait", async () => {
    const { w } = await mountHome({ today: "2026-11-04" });
    expect(primaries(w)).toHaveLength(1);
    await buttons(w, "Fait")[0]!.trigger("click");
    await vi.waitFor(() => expect(buttons(w, "Fait ✓")).toHaveLength(1));
    expect(primaries(w)).toHaveLength(1);
  });

  test("séance en cours + élément du jour fait : Reprendre seul principal", async () => {
    const { w } = await mountHome({
      today: "2026-11-02",
      journal: [seanceEntry("2026-11-02")],
      session: { stepIndex: 1, startedAt: new Date(2026, 10, 2, 9).getTime() },
    });
    expect(primaries(w)).toHaveLength(1);
    expect(primaries(w)[0]!.text()).toBe("Reprendre");
    expect(buttons(w, "Faite ✓")).toHaveLength(1);
  });

  test("double tap sur Fait : une seule entrée", async () => {
    const { w, store } = await mountHome({ today: "2026-11-04" });
    const btn = buttons(w, "Fait")[0]!;
    await btn.trigger("click");
    await btn.trigger("click");
    await vi.waitFor(() => expect(store.journal.length).toBeGreaterThan(0));
    await flushPromises();
    expect(store.journal).toHaveLength(1);
  });

  test("séance en cours absente du bundle : slug en titre, Reprendre présent", async () => {
    const { w, db } = await mountHome({
      today: "2026-11-02",
      session: { stepIndex: 0, startedAt: new Date(2026, 10, 2, 9).getTime() },
    });
    const row = (await db.session.get("current"))!;
    await db.session.put({ ...row, seance: "disparue" });
    const { store } = await (async () => ({ store: useAppStore() }))();
    await store.load();
    await flushPromises();
    expect(w.text()).toContain("disparue");
    expect(buttons(w, "Reprendre")).toHaveLength(1);
  });

  describe("ce qui compte", () => {
    test("objectif, clés de la semaine, jours tenus ; le reste optionnel", async () => {
      const days: Days = {
        lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] },
        mer: { items: [{ activity: "marche", label: "Marche" }] },
      };
      const { w } = await mountHome({
        today: "2026-11-25",
        bundle: bundleWith(days),
        journal: [seanceEntry("2026-11-23"), seanceEntry("2026-11-16")],
      });
      const block = w.get("[data-testid=what-matters]");
      expect(block.text()).toContain("Objectif : Régularité");
      const keys = w.findAll("[data-testid=keys] li");
      expect(keys.map((k) => k.text())).toEqual(["lun · Renfo", "mer · Marche"]);
      expect(keys[0]!.find("[aria-label=tenue]").exists()).toBe(true);
      expect(keys[1]!.find("[aria-label=tenue]").exists()).toBe(false);
      expect(block.text()).toContain("Le reste est optionnel.");
      expect(w.get("[data-testid=held]").text()).toBe("1 jour tenu cette semaine, 2 ce mois");
      await w.get("[data-testid=day-lun]").trigger("click");
      const articles = w.get("[data-testid=day]").findAll("article");
      expect(articles[0]!.text()).not.toContain("optionnel");
      expect(articles[1]!.text()).toContain("optionnel");
    });

    test("bande : un jour de repos avec une séance est tenu, comme dans le compte", async () => {
      const { w } = await mountHome({
        today: "2026-11-25",
        journal: [seanceEntry("2026-11-24", "kit")],
      });
      expect(w.get("[data-testid=day-mar]").text()).toContain("tenu");
      expect(w.get("[data-testid=held]").text()).toBe("1 jour tenu cette semaine, 1 ce mois");
    });

    test("bande avant le début : jour compté tenu = jour coché tenu", async () => {
      const b = bundleWith();
      const later = { ...b, programme: { ...b.programme!, start: "2026-11-30" } };
      const { w } = await mountHome({
        today: "2026-11-24",
        bundle: later,
        journal: [seanceEntry("2026-11-23", "kit")],
      });
      expect(w.get("[data-testid=day-lun]").text()).toContain("tenu");
      expect(w.get("[data-testid=held]").text()).toBe("1 jour tenu cette semaine, 1 ce mois");
    });

    test("rien de tenu : pas de ligne de jours tenus, aucun mot négatif", async () => {
      const { w } = await mountHome({ today: "2026-11-25" });
      expect(w.find("[data-testid=held]").exists()).toBe(false);
      expect(w.text()).not.toMatch(/manqué|raté|échec|série/i);
    });

    test("repos santé : le jour compte comme tenu", async () => {
      const rest: JournalEntry = {
        kind: "imprevu",
        id: imprevuId("2026-11-23", "renfo"),
        date: "2026-11-23",
        seance: "renfo",
        reason: "health",
        choice: "rest",
      };
      const { w } = await mountHome({ today: "2026-11-24", journal: [rest] });
      expect(w.get("[data-testid=held]").text()).toBe("1 jour tenu cette semaine, 1 ce mois");
    });

    test("clé manquée : « Imprévu » sur le jour passé, sans séance légère, daté de ce jour", async () => {
      const { w, store } = await mountHome({ today: "2026-11-25", bundle: withLight() });
      expect(buttons(w, "Imprévu")).toHaveLength(0); // mercredi : marche, pas de séance
      await w.get("[data-testid=day-lun]").trigger("click");
      expect(buttons(w, "Commencer")).toHaveLength(0);
      await buttons(w, "Imprévu")[0]!.trigger("click");
      await flushPromises();
      await tapSheet("Fatigue");
      expect(sheetButton("Séance légère : Douce")).toBeUndefined();
      await tapSheet("Décaler à jeudi");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toMatchObject({
        id: imprevuId("2026-11-23", "renfo"),
        date: "2026-11-23",
        choice: "moved",
        to: "2026-11-26",
      });
      await flushPromises();
      expect(w.get("[data-testid=day-lun]").text()).toContain("changé");
      expect(buttons(w, "Imprévu")).toHaveLength(0);
    });

    test("optionnel manqué : rien ne s'ouvre", async () => {
      const days: Days = { lun: { items: [{ seance: "renfo", main: true }, { seance: "kit" }] } };
      const { w } = await mountHome({
        today: "2026-11-25",
        bundle: bundleWith(days),
        journal: [seanceEntry("2026-11-23")],
      });
      await w.get("[data-testid=day-lun]").trigger("click");
      expect(buttons(w, "Imprévu")).toHaveLength(0);
    });
  });

  describe("imprévu", () => {
    const LUN = "2026-11-23";

    test("bouton secondaire sous Commencer, Commencer reste le seul principal", async () => {
      const { w } = await mountHome({ today: LUN });
      const imprevu = buttons(w, "Imprévu");
      expect(imprevu).toHaveLength(1);
      expect(imprevu[0]!.attributes("data-size")).toBe("xl");
      expect(primaries(w)).toHaveLength(1);
      expect(primaries(w)[0]!.text()).toBe("Commencer");
    });

    test("Pas le temps → Décaler à mardi : entrée écrite, carte « Décalée à mardi », Annuler la retire", async () => {
      const { w, store } = await mountHome({ today: LUN });
      await buttons(w, "Imprévu")[0]!.trigger("click");
      await flushPromises();
      await tapSheet("Pas le temps");
      await tapSheet("Décaler à mardi");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      expect(store.journal[0]).toEqual({
        kind: "imprevu",
        id: imprevuId(LUN, "renfo"),
        date: LUN,
        seance: "renfo",
        programme: "base",
        week: 4,
        reason: "time",
        choice: "moved",
        to: "2026-11-24",
      });
      await flushPromises();
      expect(w.get("[data-testid=day]").text()).toContain("Décalée à mardi");
      expect(buttons(w, "Commencer")).toHaveLength(0);
      expect(buttons(w, "Imprévu")).toHaveLength(0);
      expect(w.get("[data-testid=day-lun]").text()).toContain("changé");
      await buttons(w, "Annuler")[0]!.trigger("click");
      await vi.waitFor(() => expect(store.journal).toHaveLength(0));
      await flushPromises();
      expect(buttons(w, "Commencer")).toHaveLength(1);
      expect(w.text()).not.toContain("Décalée à mardi");
    });

    test("santé : pas de séance légère, ligne soignant, Repos → jour tenu", async () => {
      const { w, store } = await mountHome({ today: LUN, bundle: withLight() });
      await buttons(w, "Imprévu")[0]!.trigger("click");
      await flushPromises();
      await tapSheet("Santé / douleur");
      expect(document.body.textContent).toContain(HEALTH_LINE);
      expect(sheetButton("Séance légère : Douce")).toBeUndefined();
      await tapSheet("Repos");
      await vi.waitFor(() => expect(store.journal).toHaveLength(1));
      await flushPromises();
      expect(store.journal[0]).toMatchObject({ reason: "health", choice: "rest" });
      expect(w.get("[data-testid=day-lun]").text()).toContain("tenu");
      expect(w.get("[data-testid=day]").text()).toContain("Repos noté");
    });

    test("séance légère : entrée « replaced » et départ de la séance avec `replaces`", async () => {
      const { w, store, router, db } = await mountHome({ today: LUN, bundle: withLight() });
      await buttons(w, "Imprévu")[0]!.trigger("click");
      await flushPromises();
      await tapSheet("Fatigue");
      await tapSheet("Séance légère : Douce");
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
      expect(router.currentRoute.value.params.slug).toBe("douce");
      expect(store.journal[0]).toMatchObject({ choice: "replaced", replacement: "douce" });
      expect(await db.session.get("current")).toMatchObject({ seance: "douce", replaces: "renfo" });
    });

    test("séance décalée visible le jour cible, se commence normalement", async () => {
      const moved: JournalEntry = {
        kind: "imprevu",
        id: imprevuId(LUN, "renfo"),
        date: LUN,
        seance: "renfo",
        reason: "time",
        choice: "moved",
        to: "2026-11-24",
      };
      const { w, router } = await mountHome({ today: "2026-11-24", journal: [moved] });
      const day = w.get("[data-testid=day]");
      expect(day.text()).toContain("Renfo");
      expect(day.text()).toContain("décalée de lundi");
      expect(primaries(w)).toHaveLength(1);
      expect(primaries(w)[0]!.text()).toBe("Commencer");
      expect(buttons(w, "Imprévu")).toHaveLength(1);
      // Jour d'origine : l'issue s'affiche, Annuler possible (jour passé de la semaine).
      await w.get("[data-testid=day-lun]").trigger("click");
      expect(w.get("[data-testid=day]").text()).toContain("Décalée à mardi");
      expect(buttons(w, "Annuler")).toHaveLength(1);
      await w.get("[data-testid=day-mar]").trigger("click");
      await primaries(w)[0]!.trigger("click");
      await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("player"));
      expect(router.currentRoute.value.params.slug).toBe("renfo");
    });

    test("Annuler sur un jour passé de la semaine : l'entrée est effacée", async () => {
      const dropped: JournalEntry = {
        kind: "imprevu",
        id: imprevuId(LUN, "renfo"),
        date: LUN,
        seance: "renfo",
        reason: "other",
        choice: "dropped",
      };
      const { w, store } = await mountHome({ today: "2026-11-25", journal: [dropped] });
      await w.get("[data-testid=day-lun]").trigger("click");
      await buttons(w, "Annuler")[0]!.trigger("click");
      await vi.waitFor(() => expect(store.journal).toHaveLength(0));
      await flushPromises();
      expect(w.get("[data-testid=day]").text()).not.toContain("laissée");
      expect(buttons(w, "Imprévu")).toHaveLength(1);
    });

    test("séance décalée déjà faite au jour cible : pas d'Annuler au jour d'origine", async () => {
      const moved: JournalEntry = {
        kind: "imprevu",
        id: imprevuId(LUN, "renfo"),
        date: LUN,
        seance: "renfo",
        reason: "time",
        choice: "moved",
        to: "2026-11-24",
      };
      const { w } = await mountHome({
        today: "2026-11-25",
        journal: [moved, seanceEntry("2026-11-24")],
      });
      await w.get("[data-testid=day-lun]").trigger("click");
      expect(w.get("[data-testid=day]").text()).toContain("Décalée à mardi");
      expect(buttons(w, "Annuler")).toHaveLength(0);
    });

    test("derniers jours : « <titre> — Imprévu · <raison> · <issue> »", async () => {
      const { w } = await mountHome({
        today: "2026-11-24",
        journal: [
          {
            kind: "imprevu",
            id: imprevuId(LUN, "renfo"),
            date: LUN,
            seance: "renfo",
            reason: "other",
            choice: "dropped",
          },
        ],
      });
      expect(w.get("[data-testid=recent]").text()).toContain(
        "23/11 · Renfo — Imprévu · Autre · laissée",
      );
    });
  });
});

describe("« Plus » (lot 10d)", () => {
  beforeEach(() => localStorage.clear());

  const more = (w: VueWrapper) => w.get<HTMLDetailsElement>("details[data-testid=more]");

  test("avec programme : fermé par défaut, contenu dans l'ordre, sans details imbriqué", async () => {
    const { w, router } = await mountHome({ today: "2026-11-04" });
    const d = more(w);
    expect(d.element.open).toBe(false);
    expect(d.get("summary").text()).toBe("Plus");
    expect(d.findAll("details")).toHaveLength(0);
    const text = d.text();
    const order = [
      "Programme",
      "Accès rapide",
      "Toutes les séances",
      "Derniers jours",
      "Tout le journal",
      "Données",
    ];
    const positions = order.map((t) => text.indexOf(t));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    const hrefs = d.findAll("a").map((a) => a.attributes("href"));
    expect(hrefs).toContain(router.resolve({ name: "programme" }).href);
    expect(hrefs).toContain(router.resolve({ name: "data" }).href);
    // Les sections avancées ne sont plus hors de « Plus ».
    expect(d.find("[data-testid=quick]").exists()).toBe(true);
    expect(d.find("[data-testid=recent]").exists()).toBe(true);
    expect(d.find("[data-testid=all-seances]").exists()).toBe(true);
  });

  test("ouvert puis remonté : reste ouvert (localStorage home-more)", async () => {
    const first = await mountHome({ today: "2026-11-04" });
    const d = more(first.w);
    d.element.open = true;
    await d.trigger("toggle");
    expect(localStorage.getItem("home-more")).toBe("true");
    first.w.unmount();
    const { w } = await mountHome({ today: "2026-11-04" });
    expect(more(w).element.open).toBe(true);
  });

  test("valeur corrompue : fermé", async () => {
    localStorage.setItem("home-more", "n'importe quoi");
    const { w } = await mountHome({ today: "2026-11-04" });
    expect(more(w).element.open).toBe(false);
  });

  test("sans programme : pas de lien Programme, ouvert d'office", async () => {
    const { w, router } = await mountHome({
      today: "2026-11-23",
      bundle: { ...bundleWith(), programme: null },
    });
    const d = more(w);
    expect(d.element.open).toBe(true);
    const hrefs = d.findAll("a").map((a) => a.attributes("href"));
    expect(hrefs).not.toContain(router.resolve({ name: "programme" }).href);
  });

  test("sans bundle : pas de « Plus »", async () => {
    const { w } = await mountHome({ today: "2026-11-23", bundle: null });
    expect(w.find("details[data-testid=more]").exists()).toBe(false);
  });
});
