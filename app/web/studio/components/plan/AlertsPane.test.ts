// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { toRaw } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import { planState } from "../../plan-fixture";
import { useProgrammeDrafts } from "../../programme-drafts";
import { useStudioStore } from "../../store";
import PlanPage from "../../views/PlanPage.vue";

const api = vi.hoisted(() => ({ getState: vi.fn(), saveNote: vi.fn(), getProfilNote: vi.fn() }));
vi.mock("../../api", async (original) => ({ ...(await original<object>()), ...api }));

const walk = (minutes: number) => ({
  items: [{ activity: "marche", label: "Marche", main: true, minutes }],
});
const strong = { items: [{ seance: "renfo-a", main: true }] };
const jump = (sets: number) => [{ seance: "renfo-a", step: "p1", dose: { sets, reps: 8 } }];
/** Une hausse de séries en semaine 3 ; `more` : la marche s'allonge aussi, deux fois de suite. */
const plan = (more = false) => ({
  weeks: 4,
  tests: [],
  blocks: [
    { weeks: 2, days: { mar: strong, ...(more && { jeu: walk(20) }) }, changes: [] },
    { weeks: 1, days: { mar: strong, ...(more && { jeu: walk(40) }) }, changes: jump(4) },
    { weeks: 1, days: { mar: strong, ...(more && { jeu: walk(60) }) }, changes: jump(4) },
  ],
});
const AVIS =
  "# Avis\n\n## 2026-01-02 — Dr Un\n\nPremier avis.\n\n## 2026-03-04 — Dr Deux\n\n> Pas de *saut*.\n";

let view: VueWrapper;
async function open(programme: object) {
  const state = planState({}, programme);
  api.saveNote.mockResolvedValue({ ok: true, data: state });
  useStudioStore().apply(state);
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:all(.*)*", component: { template: "<i/>" } }],
  });
  await router.push("/studio/plan/plan-a?volet=regles");
  view = mount(PlanPage, {
    props: { slug: "plan-a" },
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
}
const pane = () => view.get("[data-testid=plan-pane]");
const cards = () => pane().findAll("[data-alert]");
const draft = () => useProgrammeDrafts().entry!.draft;
const tap = async (text: string) => {
  const b = pane()
    .findAll("button")
    .find((x) => x.text().startsWith(text));
  if (!b) throw new Error(`Pas de bouton « ${text} » dans : ${pane().text()}`);
  await b.trigger("click");
  await flushPromises();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  setActivePinia(createPinia());
  vi.resetAllMocks();
  api.getProfilNote.mockResolvedValue({ ok: false, error: "absent" });
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

describe("À regarder", () => {
  test("rien à regarder", async () => {
    await open({ ...plan(), blocks: [{ weeks: 4, days: { mar: strong }, changes: [] }] });
    expect(view.get("header").text()).toContain("Rien à regarder");
    expect(pane().text()).toContain("Rien à regarder dans ce plan.");
    expect(pane().text()).not.toContain("Voulu");
  });

  test("un point : sa semaine, sa règle, sa correction", async () => {
    await open(plan());
    expect(view.get("header").text()).toContain("1 point à regarder");
    expect(cards()).toHaveLength(1);
    expect(cards()[0]!.text()).toContain("Semaine 3");
    expect(cards()[0]!.text()).toContain("Seulement après deux fois réussies, sans douleur.");
    await tap("Mettre 3 ×");
    expect(draft().plan.changes).toContainEqual(
      expect.objectContaining({ week: 3, dose: { sets: 3, reps: 8 } }),
    );
  });

  test("plusieurs semaines : chaque correction dit la sienne", async () => {
    await open(plan(true));
    expect(view.get("header").text()).toMatch(/[2-9] points à regarder/);
    const labels = pane()
      .findAll("[data-alert] button")
      .map((b) => b.text())
      .filter((t) => t !== "C'est voulu");
    expect(labels.filter((t) => /^Semaine \d : mettre /.test(t)).length).toBeGreaterThan(1);
    expect(new Set(labels).size).toBe(labels.length);
  });

  test("« C'est voulu » range le point ; « Prévenir à nouveau » le rend", async () => {
    await open(plan());
    const title = cards()[0]!.get("h4").text();
    await tap("C'est voulu");
    expect(cards()).toHaveLength(0);
    expect(pane().text()).toContain("Voulu");
    expect(pane().text()).toContain(title);
    expect(view.get("header").text()).toContain("Rien à regarder");
    // Le bouton touché a disparu : le clavier reste dans le volet.
    expect(pane().element.contains(document.activeElement)).toBe(true);
    await tap("Prévenir à nouveau");
    expect(cards()).toHaveLength(1);
    expect(draft().voulu).toEqual([]);
    expect(pane().text()).not.toContain("Voulu");
  });
});

describe("jours de tests", () => {
  test("la correction nomme le test à déplacer", async () => {
    await open({
      weeks: 4,
      tests: [
        { week: 2, day: "lun", repere: "gainage" },
        { week: 2, day: "mer", repere: "gainage" },
      ],
      blocks: [
        {
          weeks: 4,
          days: { mar: strong, sam: { items: [{ seance: "bilan-essai", main: true }] } },
          changes: [],
        },
      ],
    });
    const state = toRaw(useStudioStore().state!);
    const bilan = {
      slug: "bilan-essai",
      title: "Bilan",
      type: "renfo",
      notes: "",
      phases: [{ title: "Corps", steps: [{ id: "b1", repere: "gainage", label: "Gainage" }] }],
    };
    useStudioStore().apply({
      ...state,
      studio: {
        ...state.studio,
        seances: [...state.studio.seances, bilan],
        reperes: [{ ...state.studio.reperes![0]!, court: "Planche" }],
      },
    } as unknown as typeof state);
    await flushPromises();
    expect(pane().text()).toContain("Déplacer Planche au samedi");
  });
});

describe("Médecin et kiné", () => {
  test("le dernier avis, tel quel et replié ; les autres sont dans Profil", async () => {
    api.getProfilNote.mockImplementation(async (name: string) =>
      name === "avis-soignants"
        ? { ok: true, data: { name, present: true, version: "a1", text: AVIS } }
        : { ok: false, error: "absent" },
    );
    await open(plan());
    const block = pane().get("[data-testid=plan-avis]");
    expect(block.get("h3").text()).toBe("Médecin et kiné");
    const folds = block.findAll("details");
    expect(folds).toHaveLength(1);
    expect(folds[0]!.get("summary").text()).toBe("Dr Deux, 4 mars 2026");
    expect(folds[0]!.attributes("open")).toBeUndefined();
    expect(folds[0]!.get("summary svg").attributes("aria-hidden")).toBe("true");
    expect(block.text()).toContain("Pas de saut.");
    expect(block.text()).not.toContain("Dr Un");
    const all = block.get("a");
    expect(all.text()).toBe("Tous les avis ›");
    expect(all.attributes("href")).toBe("/studio/profil/avis-soignants");
  });

  test("ce qui attend un avis se dit une fois par raison", async () => {
    await open(plan());
    expect(pane().text()).not.toContain("En attente");
    const state = toRaw(useStudioStore().state!);
    const attente = (id: string, pourquoi: string) =>
      ({ id, genre: "attente", cible: id, pourquoi, origine: "moi" }) as const;
    useStudioStore().apply({
      ...state,
      regles: {
        items: [
          attente("un", "Pas de saut."),
          attente("deux", "Pas de saut."),
          attente("trois", "Pas de corde."),
        ],
        errors: [],
      },
    });
    await flushPromises();
    const list = pane().get("[data-testid=plan-waiting]");
    expect(list.findAll("li").map((l) => l.text())).toEqual(["Pas de saut.", "Pas de corde."]);
  });

  test("note absente ou illisible : pas de bloc, rien dans la console", async () => {
    const said = (["error", "warn", "log"] as const).map((k) => vi.spyOn(console, k));
    await open(plan());
    expect(pane().text()).not.toContain("Médecin et kiné");
    for (const s of said) expect(s).not.toHaveBeenCalled();
  });
});
