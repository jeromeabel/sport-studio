// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import NewProgramme from "../components/programme/NewProgramme.vue";
import ProgrammeShelf from "../components/programme/ProgrammeShelf.vue";
import { useProgrammeDrafts } from "../programme-drafts";
import { useStudioStore } from "../store";
import ProgrammeDesk from "./ProgrammeDesk.vue";

vi.mock("../api", () => ({
  saveNote: vi.fn(),
  deleteNote: vi.fn(),
  getState: vi.fn(),
  getProfilNote: vi.fn().mockResolvedValue({ ok: false, error: "absent" }),
}));

const plan = (seance: string) => ({ items: [{ seance, main: true }] });
const state = () =>
  ({
    studio: {
      seances: [
        { slug: "a", title: "Renfo", type: "renfo", phases: [], notes: "" },
        { slug: "b", title: "Mobilité", type: "mobilite", phases: [], notes: "" },
      ],
      exercises: [],
      reperes: [],
      programmes: [
        {
          slug: "p",
          name: "Essai",
          start: "2026-11-30",
          weeks: 4,
          goal: "",
          rules: [],
          blocks: [
            { weeks: 3, changes: [], days: { lun: plan("a") } },
            { weeks: 1, changes: [], days: { lun: plan("b") } },
          ],
          notes: "",
        },
      ],
    },
    versions: { "data/programmes/p.md": "p1" },
    comments: {},
    invalid: [],
    propositions: [],
    root: "/essai",
  }) as never;

let views: VueWrapper[] = [];
const router = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:all(.*)*", name: "studio-programme", component: { template: "<i/>" } }],
  });
function open(slug: string | null = "p") {
  const global = { plugins: [router()] };
  const desk = mount(ProgrammeDesk, { props: { slug }, global, attachTo: document.body });
  const shelf = mount(ProgrammeShelf, { global, attachTo: document.body });
  views.push(desk, shelf);
  return { desk, shelf };
}

beforeEach(() => {
  setActivePinia(createPinia());
  useStudioStore().apply(state());
});
afterEach(() => {
  views.forEach((v) => v.unmount());
  views = [];
});

describe("ProgrammeDesk", () => {
  test("une seule semaine de sept jours, et ce qui en diffère en liste", () => {
    const { desk } = open();
    expect(desk.findAll("[data-day]")).toHaveLength(7);
    expect(desk.get('[data-day="lun"] [data-testid="day-main"]').text()).toBe("Renfo");
    const rows = desk.findAll('[data-testid="exception"]');
    expect(rows).toHaveLength(1);
    expect(rows[0].text()).toContain("Mobilité");
    const weeks = desk.findAll("[data-evolution]");
    expect(weeks).toHaveLength(4);
    expect(weeks[1].text()).toContain("comme la semaine type");
    expect(weeks[3].text()).toContain("Lundi : Mobilité au lieu de Renfo");
    expect(desk.get('[data-testid="week-title"]').text()).toContain("sauf 1 jour");
  });

  test("choisir une séance, puis le jour : le principal est remplacé", async () => {
    const { desk, shelf } = open();
    expect(desk.find("[data-drop]").exists()).toBe(false);
    await shelf.get('[data-row="seance:b"] button').trigger("click");
    await desk.get('[data-day="lun"] [data-drop="main"]').trigger("click");
    expect(desk.get('[data-day="lun"] [data-testid="day-main"]').text()).toBe("Mobilité");
    expect(desk.find("[data-drop]").exists()).toBe(false);
    // La semaine 4 dit maintenant la même chose que la semaine type.
    expect(desk.findAll('[data-testid="exception"]')).toHaveLength(0);
  });

  test("ouvrir une modification montre sa semaine ; la retirer rend la semaine type", async () => {
    const { desk } = open();
    await desk.get('[data-testid="exception"]').trigger("click");
    expect(desk.get('[data-testid="week-title"]').text()).toContain("Semaine 4");
    expect(desk.get('[data-day="lun"]').text()).toContain("modifié");
    await desk.get('[data-testid="week-reset"]').trigger("click");
    expect(desk.get('[data-day="lun"] [data-testid="day-main"]').text()).toBe("Renfo");
    expect(useProgrammeDrafts().entry!.draft.plan.exceptions).toEqual([]);
  });

  test("raccourcir au-delà d'une modification demande d'abord", async () => {
    const { desk } = open();
    await desk.get('[data-testid="duration"] [data-bump="-1"]').trigger("click");
    const drafts = useProgrammeDrafts();
    expect(drafts.entry!.draft.plan.weeks).toBe(4);
    const dialog = document.querySelector('[data-testid="shorten-dialog"]')!;
    expect(dialog.textContent).toContain("Mobilité");
    dialog.querySelector<HTMLElement>('[data-testid="shorten-yes"]')!.click();
    expect(drafts.entry!.draft.plan.weeks).toBe(3);
  });

  test("adresse inconnue : le dit", () => {
    expect(open("rien").desk.text()).toContain("Ce programme n'existe pas.");
  });

  test("l'ordre : semaine type, évolution, puis le reste replié avec son résumé", () => {
    const { desk } = open();
    const ids = [
      "week-calendar",
      "exceptions",
      "goal-rules",
      "coverage",
      "tests",
      "notes",
      "ending",
    ];
    const at = ids.map((id) => desk.element.innerHTML.indexOf(`data-testid="${id}"`));
    expect(at.every((n) => n >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(desk.findAll("details[open]")).toHaveLength(0);
    const line = (id: string) => desk.get(`[data-testid="${id}"] [data-testid="fold-line"]`).text();
    expect(line("goal-rules")).toBe("aucun objectif · aucune règle");
    expect(line("tests")).toBe("aucun");
    expect(line("notes")).toBe("aucune");
  });

  test("toucher la carte ouvre le menu du jour : on y choisit sans glisser", async () => {
    const { desk } = open();
    await desk.get('[data-day="mar"] [data-testid="day-edit"]').trigger("click");
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="day-choose-main"]')).not.toBeNull(),
    );
    const select = document.querySelector<HTMLSelectElement>('[data-testid="day-choose-main"]')!;
    select.value = "seance:b";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await desk.vm.$nextTick();
    expect(desk.get('[data-day="mar"] [data-testid="day-main"]').text()).toBe("Mobilité");
  });

  test("création : le rôle filtre les séances, rien n'est posé sans choix", async () => {
    const { desk } = open();
    const drafts = useProgrammeDrafts();
    const dialog = mount(NewProgramme, {
      global: { plugins: [router()] },
      attachTo: document.body,
    });
    views.push(dialog);
    drafts.creating = { from: null };
    await desk.vm.$nextTick();
    const $ = <T extends HTMLElement>(q: string): T => document.querySelector<T>(q)!;
    const click = async (q: string) => {
      $(q).click();
      await desk.vm.$nextTick();
    };
    await vi.waitFor(() => expect($('[data-new-day="lun"]')).not.toBeNull());
    await click('[data-new-day="lun"]');
    await click('[data-new-day="mer"]');
    await click('[data-role-day="lun"] [data-role="force"]');
    await click('[data-role-day="mer"] [data-role="souplesse"]');
    const select = $<HTMLSelectElement>('[data-role-day="lun"] select');
    expect([...select.options].map((o) => o.text.trim())).toEqual(["À choisir plus tard", "Renfo"]);
    select.value = "seance:a";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await desk.vm.$nextTick();
    await click('[data-testid="new-create"]');
    const made = drafts.entries["nouveau-programme"]!;
    expect(made.draft.plan.type).toEqual({ lun: { items: [{ seance: "a", main: true }] } });
    expect(JSON.stringify(made.draft)).not.toContain("force");
  });
});
