// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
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
        { slug: "a", title: "Renfo", phases: [], notes: "" },
        { slug: "b", title: "Mobilité", phases: [], notes: "" },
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
function open(slug: string | null = "p") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:all(.*)*", name: "studio-programme", component: { template: "<i/>" } }],
  });
  const global = { plugins: [router] };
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
    expect(rows[0].text()).toContain("semaine 4");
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
    expect(open("rien").desk.text()).toContain("Aucun programme « rien ».");
  });
});
