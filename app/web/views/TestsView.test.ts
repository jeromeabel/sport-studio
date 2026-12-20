// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory } from "vue-router";
import type { Bundle } from "../../domain/bundle";
import type { JournalEntry } from "../../domain/journal";
import { releveEntry, type Repere } from "../../domain/reperes";
import { bundleFixture } from "../../test/fixtures/bundle";
import { makeDb } from "../db";
import { makeRouter } from "../router";
import { appDeps, useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";
import HomeView from "./HomeView.vue";
import TestsView from "./TestsView.vue";
import TestView from "./TestView.vue";

const TODAY = "2026-12-02";
const pompes: Repere = {
  slug: "pompes",
  kind: "nombre",
  label: "Pompes",
  how: ["Après un échauffement."],
  paliers: [5, 10, 15],
  decides: "En hausse : variante plus dure.",
  every: 1,
  order: 1,
  part: "force",
};
const lacets: Repere = {
  slug: "lacets",
  kind: "palier",
  label: "Lacets",
  how: [],
  paliers: ["Assis", "Debout"],
  every: 1,
  order: 2,
  part: "geste",
  images: ["a.png", "b.png"],
};
const enPause: Repere = {
  ...pompes,
  slug: "saut",
  label: "Saut",
  order: 3,
  status: "paused",
  statusNote: "Avec le soignant.",
};
const bundle: Bundle = { ...bundleFixture, reperes: [pompes, lacets, enPause] };
const releve = (repere: Repere, date: string, value: number): JournalEntry =>
  releveEntry({ repere, date, value, now: `${date}T08:00:00.000Z` });

let w: VueWrapper;
async function open(
  component: typeof TestsView | typeof TestView | typeof HomeView,
  path: string,
  journal: JournalEntry[] = [],
) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({ id: "current", bundle, importedAt: "2026-11-01T08:00:00.000Z" });
  if (journal.length) await db.journal.bulkPut(journal);
  await useAppStore().load();
  const router = makeRouter(createMemoryHistory());
  await router.push(path);
  w = mount(component, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return router;
}
const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const click = async (text: string, inside = "body") => {
  const b = [...document.querySelectorAll<HTMLButtonElement>(`${inside} button`)].find(
    (x) => x.textContent?.trim() === text,
  )!;
  b.click();
  await flushPromises();
};
const type = async (v: string) => {
  const input = q<HTMLInputElement>('[data-testid="releve-value"]');
  input.value = v;
  input.dispatchEvent(new Event("input"));
  await flushPromises();
};
const save = () => click("Enregistrer", '[data-testid="releve-sheet"]');

beforeEach(() => setActivePinia(createPinia()));
afterEach(() => w.unmount());

describe("Mes tests", () => {
  test("cette semaine, groupes par partie, puis ceux en pause sans « Noter »", async () => {
    await open(TestsView, "/suivi/tests");
    expect(w.get('[data-testid="tests-week"]').text()).toContain("Pompes");
    expect(w.get('[data-testid="tests-force"]').text()).toContain("Pompes");
    expect(w.get('[data-testid="tests-geste"]').text()).toContain("Lacets");
    expect(w.get('[data-testid="tests-geste"]').text()).toContain("Pas encore fait");
    expect(w.find('[data-testid="tests-souplesse"]').exists()).toBe(false);
    const paused = w.get('[data-testid="tests-paused"]').text();
    expect(paused).toContain("Saut");
    expect(paused).toContain("Avec le soignant.");
    expect(paused).not.toContain("Noter");
  });

  test("dernier résultat et date ; toucher une ligne ouvre la fiche", async () => {
    const router = await open(TestsView, "/suivi/tests", [releve(pompes, "2026-11-25", 12)]);
    expect(w.get('[data-testid="test-pompes"]').text()).toContain("12 fois · 25 nov.");
    await w.get('[data-testid="test-pompes"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("test");
    expect(router.currentRoute.value.params.slug).toBe("pompes");
  });

  test("noter : relevé écrit, palier franchi → fête", async () => {
    await open(TestsView, "/suivi/tests");
    await click("Noter", '[data-testid="tests-week"]');
    await type("11");
    await save();
    await vi.waitFor(() =>
      expect(useAppStore().journal).toMatchObject([
        { kind: "releve", repere: "pompes", date: TODAY, value: 11, text: "11 fois" },
      ]),
    );
    expect(useCelebrationStore().entryId).toBe(`releve-${TODAY}-pompes`);
  });
});

describe("niveau courant (lot 18)", () => {
  test("niveau par repère, « déclaré » en atténué, rien sans relevé", async () => {
    await open(TestsView, "/suivi/tests", [
      releve(pompes, "2026-11-25", 12),
      releveEntry({
        repere: lacets,
        date: "2026-11-26",
        value: 2,
        mode: "declare",
        now: "2026-11-26T08:00:00.000Z",
      }),
    ]);
    const p = w.get('[data-testid="test-pompes"]');
    // Même texte que le dernier résultat : pas de ligne « Niveau » en double.
    // Sans image, la place est gardée : les textes restent alignés.
    expect(p.find('[data-testid="posture-slot"]').exists()).toBe(true);
    expect(p.get('[data-testid="test-last"]').text()).toContain("12 fois");
    expect(p.find('[data-testid="test-level"]').exists()).toBe(false);
    expect(p.find('[data-testid="test-declared"]').exists()).toBe(false);
    const l = w.get('[data-testid="test-lacets"]');
    expect(l.get('[data-testid="test-declared"]').text()).toBe("déclaré");
    // Déclaré se lit à côté du résultat, sans répéter le niveau.
    expect(l.get('[data-testid="test-last"]').text()).toContain("déclaré");
    expect(l.find('[data-testid="test-level"]').exists()).toBe(false);
  });

  test("niveau différent du dernier résultat (ancienne mesure plus récente) : « Niveau » reste", async () => {
    await open(TestsView, "/suivi/tests", [
      releve(pompes, "2026-11-25", 12),
      {
        ...releveEntry({
          repere: pompes,
          date: "2026-11-30",
          value: 3,
          now: "2026-11-30T08:00:00.000Z",
        }),
        unit: "temps",
      },
    ]);
    const p = w.get('[data-testid="test-pompes"]');
    expect(p.get('[data-testid="test-level"]').text()).toContain("12 fois");
  });

  test("niveaux : une barre, les atteints pleins ; pas de barre pour un nombre", async () => {
    await open(TestsView, "/suivi/tests", [
      releve(pompes, "2026-11-25", 12),
      releve(lacets, "2026-11-26", 1),
    ]);
    const l = w.get('[data-testid="test-lacets"]');
    const steps = l.findAll("[data-reached]").map((s) => s.attributes("data-reached"));
    expect(steps).toEqual(lacets.paliers.map((_, i) => String(i === 0)));
    expect(l.get('[data-testid="test-levels"]').attributes("aria-label")).toBe(
      `Niveau 1 sur ${lacets.paliers.length}`,
    );
    expect(w.find('[data-testid="test-pompes"] [data-testid="test-levels"]').exists()).toBe(false);
  });

  test("sans relevé : aucun niveau", async () => {
    await open(TestsView, "/suivi/tests");
    expect(w.find('[data-testid="test-level"]').exists()).toBe(false);
  });
});

describe("noter avec un résultat déjà là aujourd'hui", () => {
  const setDate = async (d: string) => {
    const input = q<HTMLInputElement>('[data-testid="releve-date"]');
    input.value = d;
    input.dispatchEvent(new Event("input"));
    await flushPromises();
  };

  test("« Date » plus tôt : un résultat s'ajoute, celui d'aujourd'hui reste", async () => {
    await open(TestView, "/suivi/tests/pompes", [releve(pompes, TODAY, 8)]);
    await click("Noter");
    await setDate("2026-11-30");
    await type("6");
    await save();
    await vi.waitFor(() => expect(useAppStore().journal).toHaveLength(2));
    const live = useAppStore().journal.filter((e) => !("removed" in e && e.removed));
    expect(live).toHaveLength(2);
    expect(live.map((e) => (e as { value: number }).value).sort()).toEqual([6, 8]);
  });

  test("même date : corrige celui d'aujourd'hui", async () => {
    await open(TestView, "/suivi/tests/pompes", [releve(pompes, TODAY, 8)]);
    await click("Noter");
    await type("9");
    await save();
    await vi.waitFor(() => expect(useAppStore().journal).toMatchObject([{ value: 9 }]));
    expect(useAppStore().journal).toHaveLength(1);
  });
});

describe("test dont la mesure a changé", () => {
  test("la feuille s'ouvre vide, « Enregistrer » inactif ; fiche et ligne disent « ancienne mesure »", async () => {
    const old = { ...releve(lacets, "2026-11-20", 1), text: "25 s", unit: "temps" } as JournalEntry;
    await open(TestsView, "/suivi/tests", [old]);
    expect(w.get('[data-testid="test-lacets"]').text()).toContain("(ancienne mesure)");
    w.unmount();
    await open(TestView, "/suivi/tests/lacets", [old]);
    await click("Noter");
    expect(q('[data-testid="releve-sheet"]').querySelector("input:checked")).toBeNull();
    expect(
      [...document.querySelectorAll<HTMLButtonElement>('[data-testid="releve-sheet"] button')].find(
        (b) => b.textContent?.trim() === "Enregistrer",
      )!.disabled,
    ).toBe(true);
    expect(q('[data-testid="releve-sheet"]').textContent).not.toContain("Pas encore");
  });
});

describe("fiche d'un test", () => {
  test("jamais fait : paliers sans date, ce que ça change, comment faire, pas d'historique", async () => {
    await open(TestView, "/suivi/tests/pompes");
    expect(w.get("h1").text()).toBe("Pompes");
    expect(w.get('[data-testid="test-paliers"]').text()).toContain("5 fois");
    expect(w.get('[data-testid="test-paliers"]').text()).not.toContain("atteint le");
    expect(w.get('[data-testid="test-decides"]').text()).toContain("En hausse");
    expect(w.get('[data-testid="test-how"]').text()).toContain("Après un échauffement.");
    expect(w.find('[data-testid="test-history"]').exists()).toBe(false);
    expect(w.find('[data-testid="test-note"]').exists()).toBe(true);
  });

  test("palier atteint : sa date ; corriger depuis l'historique", async () => {
    await open(TestView, "/suivi/tests/pompes", [releve(pompes, "2026-11-25", 6)]);
    expect(w.get('[data-testid="test-paliers"]').text()).toContain("atteint le 25 nov.");
    await w.get('[data-testid="history-row"]').trigger("click");
    await flushPromises();
    expect(q("[data-testid=releve-remove]")).toBeTruthy();
    await type("12");
    await save();
    await vi.waitFor(() => expect(useAppStore().journal).toMatchObject([{ value: 12 }]));
    expect(useAppStore().journal).toHaveLength(1);
    expect(useCelebrationStore().entryId).toBeNull();
  });

  test("historique : un résultat déclaré porte « déclaré »", async () => {
    await open(TestView, "/suivi/tests/pompes", [
      releve(pompes, "2026-11-18", 6),
      { ...releve(pompes, "2026-11-25", 12), mode: "declare" } as JournalEntry,
    ]);
    const rows = w.findAll('[data-testid="history-row"]');
    expect(rows[0]!.find('[data-testid="history-declared"]').text()).toBe("déclaré");
    expect(rows[1]!.find('[data-testid="history-declared"]').exists()).toBe(false);
  });

  test("historique : courbe dès deux résultats, la liste reste dessous", async () => {
    await open(TestView, "/suivi/tests/pompes", [releve(pompes, "2026-11-18", 6)]);
    expect(w.find('[data-testid="history-curve"]').exists()).toBe(false);
    w.unmount();
    await open(TestView, "/suivi/tests/pompes", [
      releve(pompes, "2026-11-18", 6),
      releve(pompes, "2026-11-25", 12),
    ]);
    const points = w.findAll('[data-testid="curve-point"]');
    expect(points).toHaveLength(2);
    expect(points[1]!.text()).toContain("12");
    expect(points[1]!.text()).toContain("25 nov.");
    expect(w.get('[data-testid="history-curve"]').text()).toContain("En nombre de fois.");
    expect(w.findAll('[data-testid="history-row"]')).toHaveLength(2);
  });

  test("effacer le dernier résultat : le précédent redevient le dernier", async () => {
    await open(TestView, "/suivi/tests/pompes", [
      releve(pompes, "2026-11-18", 6),
      releve(pompes, "2026-11-25", 12),
    ]);
    const rows = w.findAll('[data-testid="history-row"]');
    expect(rows[0]!.text()).toContain("12 fois");
    await rows[0]!.trigger("click");
    await flushPromises();
    await click("Effacer", '[data-testid="releve-sheet"]');
    await vi.waitFor(() => expect(useAppStore().journal).toHaveLength(1));
    expect(w.findAll('[data-testid="history-row"]')).toHaveLength(1);
    expect(w.get('[data-testid="history-row"]').text()).toContain("6 fois");
  });

  test("ancienne mesure : texte d'origine, effaçable, pas corrigeable", async () => {
    const old = releve(lacets, "2026-11-20", 1);
    const oldText = { ...old, text: "25 s", unit: "temps" } as JournalEntry;
    await open(TestView, "/suivi/tests/lacets", [oldText]);
    const row = w.get('[data-testid="history-old"]');
    expect(row.text()).toContain("25 s");
    expect(row.text()).toContain("(ancienne mesure)");
    expect(w.find('[data-testid="history-row"]').exists()).toBe(false);
    expect(w.get('[data-testid="test-paliers"]').text()).not.toContain("atteint le");
    await click("Effacer", '[data-testid="history-old"]');
    await vi.waitFor(() => expect(useAppStore().journal).toHaveLength(0));
  });

  test("en pause : la raison, sans « Noter »", async () => {
    await open(TestView, "/suivi/tests/saut");
    expect(w.get('[data-testid="test-paused"]').text()).toBe("Avec le soignant.");
    expect(w.find('[data-testid="test-note"]').exists()).toBe(false);
  });

  test("slug inconnu : message", async () => {
    await open(TestView, "/suivi/tests/nope");
    expect(w.find('[data-testid="test-unknown"]').exists()).toBe(true);
  });
});

describe("accueil", () => {
  test("un toucher ouvre la feuille ; la rangée part une fois noté", async () => {
    const router = await open(HomeView, "/");
    expect(w.get('[data-testid="weekly-test"]').text()).toContain("Pompes");
    await w.get('[data-testid="weekly-test"]').trigger("click");
    await flushPromises();
    expect(q('[data-testid="releve-sheet"]')).toBeTruthy();
    expect(router.currentRoute.value.name).toBe("home");
    await type("6");
    await save();
    await vi.waitFor(() => expect(useAppStore().journal).toHaveLength(1));
    await flushPromises();
    expect(w.find('[data-testid="weekly-test"]').exists()).toBe(false);
  });

  test("rien si le test de la semaine est fait", async () => {
    await open(HomeView, "/", [releve(pompes, TODAY, 6)]);
    expect(w.find('[data-testid="weekly-test"]').exists()).toBe(false);
  });
});

describe("Prochain bilan", () => {
  test("carte : jour, tests, durée ; toucher ouvre la fiche à ce jour", async () => {
    const bilan = {
      slug: "bilan",
      title: "Bilan de forme",
      minutes: 20,
      phases: [{ title: "Tout", steps: [{ id: "t1", repere: "pompes", label: "" }] }],
    };
    const p = bundleFixture.programme!;
    // TODAY = mercredi 2026-12-02 ; bilan le samedi suivant (2026-12-05) dans la semaine 1.
    const b = {
      ...bundle,
      seances: [...bundle.seances, bilan],
      programme: {
        ...p,
        start: "2026-11-30",
        schedule: p.schedule.map((w) => ({
          ...w,
          days: { ...w.days, sam: { items: [{ seance: "bilan", main: true }] } },
        })),
      },
    } as unknown as Bundle;
    const db = makeDb(crypto.randomUUID());
    appDeps.db = db;
    appDeps.today = () => TODAY;
    await db.bundle.put({ id: "current", bundle: b, importedAt: "2026-11-01T08:00:00.000Z" });
    await useAppStore().load();
    const router = makeRouter(createMemoryHistory());
    await router.push("/suivi/tests");
    w = mount(TestsView, { global: { plugins: [router] }, attachTo: document.body });
    await flushPromises();
    const card = w.get('[data-testid="tests-bilan"]');
    expect(card.text()).toContain("Bilan de forme");
    expect(card.text()).toContain("Samedi 5 décembre · 1 test · 20 min");
    await card.get("a").trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.params.slug).toBe("bilan");
    expect(router.currentRoute.value.query.jour).toBe("2026-12-05");
  });

  test("pas de bilan au programme : pas de carte", async () => {
    await open(TestsView, "/suivi/tests");
    expect(w.find('[data-testid="tests-bilan"]').exists()).toBe(false);
  });
});
