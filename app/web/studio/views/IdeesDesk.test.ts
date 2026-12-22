// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import { closeProposition, seanceFromProposition } from "../api";
import IdeesAside from "../components/idees/IdeesAside.vue";
import IdeesNav from "../components/idees/IdeesNav.vue";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import IdeesDesk from "./IdeesDesk.vue";

vi.mock("../api", () => ({
  saveNote: vi.fn(),
  deleteNote: vi.fn(),
  getState: vi.fn(),
  getUsage: vi.fn(async () => ({ seances: [], programmes: [] })),
  seanceFromProposition: vi.fn(),
  acceptProgramme: vi.fn(),
  closeProposition: vi.fn(),
}));

const seance = (steps: object[]) => ({
  title: "Renfo doux",
  phases: [{ title: "Corps", steps }],
});
const note = (slug: string, date: string, steps: object[]) => ({
  slug,
  path: `data/propositions/${slug}.md`,
  body: "Le détail du pourquoi.",
  version: `v-${slug}`,
  proposition: {
    kind: "seance",
    date,
    status: "open",
    summary: `Résumé de ${slug}`,
    slug: "renfo-doux",
    seance: seance(steps),
    sources: [{ text: "Une source inventée" }],
  },
});
const state = (propositions: object[]) =>
  ({
    studio: {
      seances: [],
      exercises: [
        { slug: "planche", name: "Planche", type: "renfo", zones: [], cues: [], postures: [] },
      ],
      reperes: [],
      programmes: [],
      conseils: [],
      savoir: [],
    },
    versions: {},
    comments: {},
    invalid: [],
    errors: [],
    warnings: [],
    journal: { sessions: [] },
    materiel: { state: "absente", value: null, version: null },
    objectifs: [],
    cibles: { sources: [], savoir: [] },
    propositions,
    root: "/essai",
  }) as never;

const ok = { id: "s1", slug: "planche", label: "Planche" };
const unknown = { id: "s2", slug: "inconnu", label: "Inconnu" };
let views: VueWrapper[] = [];
async function open(slug: string | null, propositions: object[]) {
  useStudioStore().apply(state(propositions));
  const stub = { template: "<i/>" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/idees/:slug", name: "studio-proposition", component: stub },
      { path: "/idees", name: "studio-propositions", component: stub },
      { path: "/seances", name: "studio-seances", component: stub },
      { path: "/seances/:slug", name: "studio-seance", component: stub },
      { path: "/x/:slug/:exo", name: "studio-proposition-exercise", component: stub },
      { path: "/:all(.*)*", name: "autre", component: stub },
    ],
  });
  await router.push(slug ? `/idees/${slug}` : "/idees");
  const global = { plugins: [router] };
  const nav = mount(IdeesNav, { global, attachTo: document.body });
  const desk = mount(IdeesDesk, { props: { slug }, global, attachTo: document.body });
  const aside = mount(IdeesAside, { global, attachTo: document.body });
  views.push(nav, desk, aside);
  await flushPromises();
  return { nav, desk, aside, router };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.spyOn(studioClock, "today").mockReturnValue("2026-12-22");
});
afterEach(() => {
  views.forEach((v) => v.unmount());
  views = [];
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("IdeesDesk", () => {
  test("l'idée s'ouvre dans l'éditeur de séance, avec ses raisons à droite", async () => {
    const { desk, nav, aside } = await open("a", [note("a", "2026-12-21", [ok])]);
    expect(desk.find('[data-testid="idea-desk"]').exists()).toBe(true);
    expect(desk.html()).toContain("Planche");
    expect(desk.find('[data-testid="old"]').exists()).toBe(false);
    expect(desk.get('[data-testid="idea-take"]').attributes("aria-disabled")).toBe("false");
    expect(nav.text()).toContain("Résumé de a");
    expect(aside.text()).toContain("Le détail du pourquoi.");
    expect(aside.text()).toContain("Une source inventée");
  });

  test("exercice inconnu : « Je prends » attend, la raison est écrite", async () => {
    const { desk } = await open("a", [note("a", "2026-12-21", [ok, unknown])]);
    const take = desk.get('[data-testid="idea-take"]');
    expect(take.attributes("aria-disabled")).toBe("true");
    expect(desk.get('[data-testid="idea-reason"]').text()).toMatch(/^À régler d'abord : ./);
    expect(desk.get('[data-testid="blockers"]').text()).toContain("1 point à régler");
    await take.trigger("click");
    expect(seanceFromProposition).not.toHaveBeenCalled();
  });

  test("plus de 7 jours : l'idée est dite ancienne", async () => {
    const { desk } = await open("a", [note("a", "2026-12-10", [ok])]);
    expect(desk.get('[data-testid="old"]').text()).toContain("ton programme a pu changer");
  });

  test("« Garder pour plus tard » passe à l'idée d'après, sinon aux séances", async () => {
    const both = [note("a", "2026-12-21", [ok]), note("b", "2026-12-20", [ok])];
    const { desk, router } = await open("a", both);
    await desk.get('[data-testid="idea-keep"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.params.slug).toBe("b");
  });

  test("« Non merci » : 6 s pour annuler avant que la note soit touchée", async () => {
    const { desk, nav, router } = await open("a", [note("a", "2026-12-21", [ok])]);
    vi.mocked(closeProposition).mockResolvedValue({ ok: true, data: state([]) });
    vi.useFakeTimers();
    await desk.get('[data-testid="idea-refuse"]').trigger("click");
    expect(closeProposition).not.toHaveBeenCalled();
    expect(nav.text()).toContain("Aucune idée en attente.");
    await vi.advanceTimersByTimeAsync(6100);
    expect(closeProposition).toHaveBeenCalledTimes(1);
    expect(router.currentRoute.value.name).toBe("studio-seances");
  });

  test("sans idée : une phrase, aucun bouton", async () => {
    const { desk } = await open(null, []);
    expect(desk.text()).toContain("Aucune idée en attente.");
    expect(desk.find("button").exists()).toBe(false);
  });
});
