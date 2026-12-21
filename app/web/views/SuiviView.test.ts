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
import { useCelebrationStore } from "../stores/celebration";
import SuiviView from "./SuiviView.vue";

/** Programme de 4 semaines depuis le lundi 2026-11-30, sans tests prévus. */
const programme = { ...programmeFixture, start: "2026-11-30" };
const bundle: Bundle = { ...bundleFixture, programme };

const TODAY = "2026-12-02"; // mercredi, semaine 1

const pompes: Repere = {
  slug: "pompes",
  kind: "nombre",
  label: "Pompes",
  how: ["Après un échauffement."],
  paliers: [5, 10, 15],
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
const poids: Repere = {
  slug: "poids-demo",
  kind: "poids",
  label: "Poids",
  how: [],
  paliers: [1, 2],
  every: 1,
  order: 3,
  part: "mesure",
  lignes: [{ valeur: 58, libelle: "ligne démo" }],
};
const enPause: Repere = {
  ...pompes,
  slug: "saut",
  label: "Saut",
  order: 4,
  status: "paused",
  statusNote: "Avec le soignant.",
};
const withTests: Bundle = { ...bundle, reperes: [pompes] };
const all: Bundle = { ...bundle, reperes: [pompes, lacets, poids, enPause] };
const withKeys: Bundle = {
  ...all,
  programme: { ...programme, keys: ["poids-demo", "lacets", "pompes"] },
};

const releve = (repere: Repere, date: string, value: number): JournalEntry =>
  releveEntry({ repere, date, value, now: `${date}T08:00:00.000Z` });

/** Pesées du lundi et du mardi ; Lacets deux fois (niveau 1 puis 2) ; Pompes une fois. */
const KEY_JOURNAL = [
  releve(poids, "2026-11-30", 60),
  releve(poids, "2026-12-01", 59.4),
  releve(lacets, "2026-11-20", 1),
  releve(lacets, "2026-11-27", 2),
  releve(pompes, "2026-11-25", 12),
];

let w: VueWrapper;
async function mountSuivi(opts: { b?: Bundle; journal?: JournalEntry[]; path?: string } = {}) {
  const db = makeDb(crypto.randomUUID());
  appDeps.db = db;
  appDeps.today = () => TODAY;
  await db.bundle.put({
    id: "current",
    bundle: opts.b ?? bundle,
    importedAt: "2026-11-01T08:00:00.000Z",
  });
  const journal = opts.journal ?? [];
  if (journal.length) await db.journal.bulkPut(journal);
  setActivePinia(createPinia());
  const store = useAppStore();
  await store.load();
  const router = makeRouter(createMemoryHistory());
  await router.push(opts.path ?? "/suivi");
  await router.isReady();
  w = mount(SuiviView, { global: { plugins: [router] }, attachTo: document.body });
  await flushPromises();
  return { w, store, router };
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const type = async (v: string) => {
  const input = q<HTMLInputElement>('[data-testid="releve-value"]');
  input.value = v;
  input.dispatchEvent(new Event("input"));
  await flushPromises();
};
const save = async () => {
  [...document.querySelectorAll<HTMLButtonElement>('[data-testid="releve-sheet"] button')]
    .find((x) => x.textContent?.trim() === "Enregistrer")!
    .click();
  await flushPromises();
};

beforeEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

afterEach(() => {
  w?.unmount();
  vi.restoreAllMocks();
});

describe("SuiviView", () => {
  test("titre « Progrès », premier niveau : pas de retour", async () => {
    await mountSuivi();
    expect(w.get("h1").text()).toBe("Progrès");
    expect(w.find("[data-testid=back]").exists()).toBe(false);
  });

  test("ordre : test de la semaine, tests clés, tous les tests, Notes", async () => {
    await mountSuivi({ b: withKeys, journal: [releve(poids, "2026-11-30", 60)] });
    const order = w
      .findAll(
        "[data-testid=weekly-test], [data-testid=key-tests], [data-testid=all-tests], [data-testid=notes-row]",
      )
      .map((x) => x.attributes("data-testid"));
    expect(order).toEqual(["weekly-test", "key-tests", "all-tests", "notes-row"]);
  });

  test("plus de mois, plus de tuiles Programme / Tests, plus de lien Calendrier", async () => {
    await mountSuivi({ b: withKeys, journal: KEY_JOURNAL });
    for (const id of ["cal-month", "month-prev", "programme-tile", "tests-tile", "tiles"])
      expect(w.find(`[data-testid=${id}]`).exists()).toBe(false);
    expect(w.text()).not.toContain("Calendrier");
    expect(w.text()).not.toContain("jour tenu");
  });

  test("?mois= : le mois vit au Calendrier, Progrès y mène", async () => {
    const { router } = await mountSuivi({ path: "/suivi?mois=2026-11" });
    expect(router.currentRoute.value.fullPath).toBe("/calendrier?mois=2026-11");
  });

  test("la rangée du test de la semaine est le composant partagé avec l'accueil", async () => {
    await mountSuivi({ b: withTests });
    expect(w.findComponent({ name: "WeekTestRow" }).exists()).toBe(true);
  });

  test("aucun bouton plein sur la page", async () => {
    await mountSuivi({ b: withKeys, journal: KEY_JOURNAL });
    expect(w.find('[data-variant="default"]').exists()).toBe(false);
  });

  test("Notes : rangée › vers /suivi/notes", async () => {
    await mountSuivi();
    const row = w.get("[data-testid=notes-row]");
    expect(row.attributes("href")).toBe("/suivi/notes");
    expect(row.find("svg.lucide-chevron-right").exists()).toBe(true);
  });
});

describe("SuiviView : tests clés", () => {
  test("tuiles dans l'ordre de keys, valeur, ligne, mini-courbe", async () => {
    await mountSuivi({ b: withKeys, journal: KEY_JOURNAL });
    const section = w.get("[data-testid=key-tests]");
    expect(norm(section.get("h2").text())).toBe(`Tests clés · ${programme.name}`);
    const tiles = section.findAll("[data-testid=key-tile]");
    expect(tiles.map((t) => t.attributes("data-slug"))).toEqual(["poids-demo", "lacets", "pompes"]);
    const [p, l, n] = tiles;
    expect(p!.get("[data-testid=key-value]").text()).toBe("59,4 kg");
    expect(norm(p!.get("[data-testid=key-line]").text())).toBe("−0,6 depuis le départ");
    expect(p!.find("[data-testid=mini-curve]").exists()).toBe(true);
    expect(p!.findAll("[data-testid=mini-line]")).toHaveLength(1);
    expect(l!.get("[data-testid=key-value]").text()).toBe("Niveau 2 / 2");
    expect(l!.get("[data-testid=key-line]").text()).toBe("Debout");
    expect(l!.get("[data-testid=mini-curve]").attributes("data-steps")).toBe("true");
    // Un seul résultat : la valeur seule, sans courbe ni ligne.
    expect(n!.get("[data-testid=key-value]").text()).toBe("12 fois");
    expect(n!.find("[data-testid=mini-curve]").exists()).toBe(false);
    expect(n!.find("[data-testid=key-line]").exists()).toBe(false);
    expect(section.get(".grid").classes()).toContain("grid-cols-2");
  });

  test("tuile : lien › vers la fiche du test", async () => {
    const { router } = await mountSuivi({ b: withKeys, journal: KEY_JOURNAL });
    const tile = w.get("[data-testid=key-tile][data-slug=lacets]");
    expect(tile.attributes("href")).toBe("/suivi/tests/lacets");
    expect(tile.find("svg.lucide-chevron-right").exists()).toBe(true);
    await tile.trigger("click");
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe("test"));
  });

  test("nom sur deux lignes au plus, jamais tronqué sur une ligne ; icône et › sur la première", async () => {
    await mountSuivi({ b: withKeys, journal: KEY_JOURNAL });
    const head = w.get("[data-testid=key-tile][data-slug=lacets] [data-testid=key-head]");
    const label = head.get("[data-testid=key-label]");
    expect(label.classes()).toContain("line-clamp-2");
    expect(label.classes()).not.toContain("truncate");
    expect(head.classes()).toContain("items-start");
    // Hauteur du nom réservée sur deux lignes : les tuiles d'une rangée restent alignées.
    expect(label.classes()).toContain("min-h-[2lh]");
  });

  test("jamais noté : « Pas encore noté »", async () => {
    await mountSuivi({ b: withKeys });
    const tile = w.get("[data-testid=key-tile][data-slug=pompes]");
    expect(tile.get("[data-testid=key-value]").text()).toBe("Pas encore noté");
  });

  test("sans keys (bundle d'avant le lot 21) : pas de section « Tests clés »", async () => {
    await mountSuivi({ b: all, journal: KEY_JOURNAL });
    expect(w.find("[data-testid=key-tests]").exists()).toBe(false);
    expect(w.text()).not.toContain("Tests clés");
    expect(w.find("[data-testid=all-tests]").exists()).toBe(true);
  });
});

describe("SuiviView : test de la semaine", () => {
  test("rangée à contour sans signe, ouvre la feuille ; absente une fois noté", async () => {
    const { router } = await mountSuivi({ b: withTests });
    const row = w.get("[data-testid=weekly-test]");
    expect(row.text()).toContain("Pompes");
    expect(row.element.tagName).toBe("BUTTON");
    expect(row.find("svg.lucide-chevron-right").exists()).toBe(false);
    expect(row.find("svg.lucide-chevron-down").exists()).toBe(false);
    await row.trigger("click");
    await flushPromises();
    expect(q('[data-testid="releve-sheet"]')).toBeTruthy();
    expect(router.currentRoute.value.name).toBe("suivi");
    await type("11");
    await save();
    await vi.waitFor(() =>
      expect(useAppStore().journal).toMatchObject([
        { kind: "releve", repere: "pompes", date: TODAY, value: 11, text: "11 fois" },
      ]),
    );
    expect(useCelebrationStore().entryId).toBe(`releve-${TODAY}-pompes`);
    await flushPromises();
    expect(w.find("[data-testid=weekly-test]").exists()).toBe(false);
  });

  test("déjà noté cette semaine : rien, sans place vide", async () => {
    await mountSuivi({ b: withTests, journal: [releve(pompes, TODAY, 6)] });
    expect(w.find("[data-testid=weekly-test]").exists()).toBe(false);
    expect(w.text()).not.toContain("Le test de la semaine");
  });
});

describe("SuiviView : tous les tests", () => {
  test("groupes par partie en TestRow, puis « En pause » repliée", async () => {
    await mountSuivi({ b: all });
    const allTests = w.get("[data-testid=all-tests]");
    expect(allTests.get("h2").text()).toBe("Tous les tests");
    expect(w.get('[data-testid="tests-force"]').text()).toContain("Pompes");
    expect(w.get('[data-testid="tests-geste"]').text()).toContain("Lacets");
    expect(w.get('[data-testid="tests-geste"]').text()).toContain("Pas encore fait");
    expect(w.get('[data-testid="tests-mesure"]').text()).toContain("Poids");
    expect(w.find('[data-testid="tests-souplesse"]').exists()).toBe(false);
    expect(w.find('[data-testid="test-pompes"]').attributes("href")).toBe("/suivi/tests/pompes");
    const paused = w.get('[data-testid="tests-paused"]');
    expect(paused.element.tagName).toBe("DETAILS");
    expect(paused.attributes("open")).toBeUndefined();
    expect(paused.get("summary").find("svg.lucide-chevron-down").exists()).toBe(true);
    expect(paused.text()).toContain("Saut");
    expect(paused.text()).toContain("Avec le soignant.");
    expect(paused.text()).not.toContain("Noter");
    // Une rangée qui ouvre une page porte ›, comme toute rangée de navigation.
    const row = paused.get("[data-testid=paused-row]");
    expect(row.attributes("href")).toBe("/suivi/tests/saut");
    expect(row.find("svg.lucide-chevron-right").exists()).toBe(true);
  });

  test("sans test en pause : pas de dépliage", async () => {
    await mountSuivi({ b: withTests });
    expect(w.find('[data-testid="tests-paused"]').exists()).toBe(false);
  });

  test("dernier résultat et date ; toucher une ligne ouvre la fiche", async () => {
    const { router } = await mountSuivi({ b: all, journal: [releve(pompes, "2026-11-25", 12)] });
    expect(w.get('[data-testid="test-pompes"]').text()).toContain("12 fois · 25 nov.");
    await w.get('[data-testid="test-pompes"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("test");
    expect(router.currentRoute.value.params.slug).toBe("pompes");
  });

  test("niveau par repère, « déclaré » en atténué, rien sans relevé", async () => {
    await mountSuivi({
      b: all,
      journal: [
        releve(pompes, "2026-11-25", 12),
        releveEntry({
          repere: lacets,
          date: "2026-11-26",
          value: 2,
          mode: "declare",
          now: "2026-11-26T08:00:00.000Z",
        }),
      ],
    });
    const p = w.get('[data-testid="test-pompes"]');
    expect(p.find('[data-testid="posture-slot"]').exists()).toBe(true);
    expect(p.get('[data-testid="test-last"]').text()).toContain("12 fois");
    expect(p.find('[data-testid="test-level"]').exists()).toBe(false);
    const l = w.get('[data-testid="test-lacets"]');
    expect(l.get('[data-testid="test-declared"]').text()).toBe("déclaré");
    expect(l.find('[data-testid="test-level"]').exists()).toBe(false);
  });

  test("niveau différent du dernier résultat (ancienne mesure plus récente) : « Niveau » reste", async () => {
    await mountSuivi({
      b: all,
      journal: [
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
      ],
    });
    expect(w.get('[data-testid="test-pompes"] [data-testid="test-level"]').text()).toContain(
      "12 fois",
    );
  });

  test("niveaux : une barre, les atteints pleins ; pas de barre pour un nombre", async () => {
    await mountSuivi({
      b: all,
      journal: [releve(pompes, "2026-11-25", 12), releve(lacets, "2026-11-26", 1)],
    });
    const l = w.get('[data-testid="test-lacets"]');
    expect(l.findAll("[data-reached]").map((s) => s.attributes("data-reached"))).toEqual([
      "true",
      "false",
    ]);
    expect(l.get('[data-testid="test-levels"]').attributes("aria-label")).toBe("Niveau 1 sur 2");
    expect(w.find('[data-testid="test-pompes"] [data-testid="test-levels"]').exists()).toBe(false);
  });

  test("ancienne mesure : la ligne le dit", async () => {
    const old = { ...releve(lacets, "2026-11-20", 1), text: "25 s", unit: "temps" } as JournalEntry;
    await mountSuivi({ b: all, journal: [old] });
    expect(w.get('[data-testid="test-lacets"]').text()).toContain("(ancienne mesure)");
  });

  test("sans test : message, sans section", async () => {
    await mountSuivi();
    expect(w.find("[data-testid=all-tests]").exists()).toBe(false);
    expect(w.text()).toContain("Aucun test pour l'instant.");
  });
});
