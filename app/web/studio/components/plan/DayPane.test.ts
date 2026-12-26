// @vitest-environment jsdom
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryHistory, createRouter, type Router } from "vue-router";
import { resolveSchedule } from "../../../../domain/programme";
import type { Day, DayItem } from "../../../../domain/schema";
import { planState } from "../../plan-fixture";
import { formProgramme } from "../../programme";
import { draftForm, useProgrammeDrafts } from "../../programme-drafts";
import { useSeanceDrafts } from "../../seance-drafts";
import { useStudioStore } from "../../store";
import PlanPage from "../../views/PlanPage.vue";

const api = vi.hoisted(() => ({ getState: vi.fn(), saveNote: vi.fn(), getProfilNote: vi.fn() }));
vi.mock("../../api", async (original) => ({ ...(await original<object>()), ...api }));

const exo = (slug: string, movement?: string, type = "renfo") => ({
  slug,
  name: slug,
  type,
  ...(movement && { movement }),
  zones: [],
  equipment: [],
  postures: [],
  cues: [],
  notes: "",
  private: false,
});
const seance = (slug: string, title: string, phases: object[], more: object = {}) => ({
  slug,
  title,
  type: "renfo",
  notes: "",
  phases,
  ...more,
});
const corps = (...steps: object[]) => [{ title: "Corps", steps }];
const SEANCES = [
  seance("renfo-a", "Renfo A", [
    { title: "Échauffement", steps: [{ id: "e1", label: "Cercles", dose: { duration: 30 } }] },
    ...corps(
      { id: "p1", slug: "pompe", label: "Pompes", dose: { sets: 2, reps: [8, 10] } },
      { id: "p2", slug: "planche", label: "Planche", dose: { sets: 2, hold: 10 } },
      { id: "p3", slug: "planche", label: "Tapis", dose: { duration: 30 } },
      { id: "p4", slug: "pompe", label: "Cachée", dose: { reps: 5 }, status: "paused" },
      {
        id: "p5",
        slug: "pompe",
        label: "Fragile",
        detail: "Petite amplitude",
        dose: { reps: 5 },
        status: "caution",
      },
      { id: "p6", label: "Respirer", detail: "Tranquille" },
    ),
  ]),
  seance(
    "renfo-b",
    "Renfo B",
    corps({ id: "b1", slug: "tirage", label: "Tirage", dose: { sets: 2, reps: 5 } }),
  ),
  seance("tours", "Circuit", [
    {
      title: "Corps",
      rounds: { count: 3, between: 0, rest: 0 },
      steps: [{ id: "t1", slug: "tirage", label: "Tour tirage", dose: { duration: 30 } }],
    },
  ]),
  seance("tests", "Bilan", corps({ id: "r1", repere: "gainage", label: "Gainage" })),
];
const NOTE = "**Doucement** ce jour-là";
const days = {
  mar: { note: NOTE, items: [{ seance: "renfo-a", main: true }] },
  mer: { items: [{ seance: "tours", main: true }] },
  jeu: { items: [{ activity: "marche", label: "Marche", main: true, minutes: [20, 30] }] },
  ven: { items: [{ activity: "velo", label: "Vélo", main: true }] },
  sam: { items: [{ seance: "renfo-b", main: true }, { seance: "tests" }] },
};
const state = (programme: object = {}) => {
  const base = planState(
    {},
    { weeks: 6, objectifs: [], tests: [], blocks: [{ weeks: 6, days, changes: [] }], ...programme },
  );
  return {
    ...base,
    studio: {
      ...base.studio,
      exercises: [exo("pompe", "pousser"), exo("planche", "tronc-face"), exo("tirage", "tirer")],
      seances: SEANCES,
    },
  } as unknown as typeof base;
};

let view: VueWrapper;
let router: Router;
async function open(week: number, jour: string, programme: object = {}) {
  // L'écriture en attente part à la fermeture de la page : le serveur répond l'état entier.
  api.saveNote.mockResolvedValue({ ok: true, data: state(programme) });
  useStudioStore().apply(state(programme));
  router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:all(.*)*", component: { template: "<i/>" } }],
  });
  await router.push(`/studio/plan/plan-a?volet=jour&semaine=${week}&jour=${jour}`);
  view = mount(PlanPage, {
    props: { slug: "plan-a" },
    global: { plugins: [router] },
    attachTo: document.body,
  });
  await flushPromises();
}
const pane = () => view.get("[data-testid=plan-pane]");
const find = (text: string) =>
  pane()
    .findAll("button")
    .find((b) => b.text().startsWith(text));
const tap = async (text: string) => {
  const b = find(text);
  if (!b) throw new Error(`Pas de bouton « ${text} » dans : ${pane().text()}`);
  await b.trigger("click");
  await flushPromises();
};
const bump = async (label: string, times = 1) => {
  for (let i = 0; i < times; i++)
    await pane().get(`button[aria-label="${label}"]`).trigger("click");
};
const programme = () => {
  const e = useProgrammeDrafts().entry!;
  return formProgramme(draftForm(e.draft), e.slug);
};
const weeks = () => resolveSchedule(programme(), SEANCES as never).weeks;
const items = (day: Day) =>
  weeks().map((w) =>
    (w.days[day]?.items ?? [])
      .map((i: DayItem) => ("seance" in i ? i.seance : i.activity))
      .join("+"),
  );
const doses = (s: string, id: string) => weeks().map((w) => w.doses[s]?.[id]);
const minutes = (day: Day) =>
  weeks().map((w) => {
    const i = w.days[day]?.items[0];
    return i && "activity" in i ? i.minutes : undefined;
  });

beforeEach(() => {
  setActivePinia(createPinia());
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  api.getProfilNote.mockResolvedValue({ ok: false, error: "absent" });
});
afterEach(() => {
  view.unmount();
  vi.useRealTimers();
});

describe("lire un jour", () => {
  test("la séance, ses exercices du corps ; « paused » absente, « caution » sans réglage", async () => {
    await open(3, "mardi");
    const text = pane().text();
    expect(text).toContain("Renfo A");
    expect(text).toContain("Force");
    expect(text).toContain("Les exercices");
    expect(text).not.toContain("Cachée");
    expect(text).not.toContain("Cercles");
    expect(text).toContain("Avec 1 exercice d'échauffement et de retour au calme.");
    const caution = pane().get("[data-step=p5]");
    expect(caution.text()).toContain("Prudence");
    expect(caution.text()).toContain("Petite amplitude");
    expect(caution.find("button").exists()).toBe(false);
    expect(pane().get("[data-step=p6]").find("button").exists()).toBe(false);
    expect(pane().get("a").attributes("href")).toContain("/studio/seances/renfo-a");
  });

  test("le nom court, la durée de la semaine et le but, comme dans la grille", async () => {
    const [first, ...others] = SEANCES;
    const own = { ...first, plan: { court: "Haut", but: "Pousser sans forcer" } };
    await open(3, "mardi");
    const base = state();
    useStudioStore().apply({
      ...base,
      studio: { ...base.studio, seances: [own, ...others] },
    } as unknown as typeof base);
    await flushPromises();
    expect(pane().get("h3").text()).toBe("Haut");
    expect(pane().get("h3 + p").text()).toMatch(/^Force · \d+ min$/);
    expect(pane().get("[data-testid=day-goal]").text()).toBe("Pousser sans forcer");
    expect(pane().text()).not.toContain("Chiffres de la semaine");
  });

  test("les tours ajoutés une semaine allongent la durée de cette semaine", async () => {
    const programme = {
      blocks: [
        { weeks: 3, days, changes: [] },
        { weeks: 3, days, changes: [], rounds: [{ seance: "tours", step: "t1", count: 12 }] },
      ],
    };
    const shown = async (week: number) => {
      await open(week, "mercredi", programme);
      const text = pane().get("h3 + p").text();
      if (week === 1) view.unmount();
      return Number(/(\d+) min/.exec(text)![1]);
    };
    const before = await shown(1);
    expect(await shown(4)).toBeGreaterThan(before);
  });

  test("un texte du jour qui redit le titre et la durée ne se montre pas", async () => {
    const walk = (note: string) => ({
      blocks: [
        {
          weeks: 6,
          days: {
            jeu: {
              note,
              items: [{ activity: "marche", label: "Marche", main: true, minutes: [20, 30] }],
            },
          },
          changes: [],
        },
      ],
    });
    await open(1, "jeudi", walk("**Marche** : 20 à 30 min."));
    expect(pane().find("[data-testid=day-note]").exists()).toBe(false);
    view.unmount();
    setActivePinia(createPinia());
    await open(1, "jeudi", walk("Marche : 45 min."));
    expect(pane().find("[data-testid=day-note]").exists()).toBe(true);
    view.unmount();
    setActivePinia(createPinia());
    await open(1, "jeudi", walk("Marche, sans côte."));
    expect(pane().find("[data-testid=day-note]").exists()).toBe(true);
  });

  test("un seul exercice ouvert ; toucher encore le referme", async () => {
    await open(3, "mardi");
    const state = () =>
      pane()
        .findAll("[data-step] button[aria-expanded]")
        .map((b) => b.attributes("aria-expanded"));
    expect(state()).toEqual(["true", "false", "false"]);
    await tap("Planche");
    expect(state()).toEqual(["false", "true", "false"]);
    await tap("Planche");
    expect(state()).toEqual(["false", "false", "false"]);
  });

  test("une séance de bilan ne se présente pas comme un effort", async () => {
    const only = { sam: { items: [{ seance: "tests", main: true }] } };
    await open(1, "samedi", { blocks: [{ weeks: 6, days: only, changes: [] }] });
    const about = view.get("[data-testid=plan-pane] h3 + p").text();
    expect(about).toMatch(/^Tests/);
    expect(about).not.toMatch(/Force|Souffle|Souplesse/);
  });

  test("deux séances : des onglets, chacun sa liste", async () => {
    await open(3, "samedi");
    expect(pane().text()).toContain("Tirage");
    await tap("Bilan");
    expect(pane().text()).toContain("Les tests");
    expect(pane().text()).toContain("Gainage");
    expect(pane().find("[data-step=b1]").exists()).toBe(false);
  });

  test("le texte du jour se lit mis en forme, sans astérisques", async () => {
    await open(3, "mardi");
    const p = pane().get("[data-testid=day-note]");
    expect(p.text()).toBe("Doucement ce jour-là");
    expect(p.get("strong").text()).toBe("Doucement");
  });

  test("le texte du jour se retire, cette semaine et les suivantes", async () => {
    await open(3, "mardi");
    expect(pane().text()).toContain("Doucement");
    await tap("Retirer ce texte");
    expect(weeks().map((w) => w.days.mar?.note)).toEqual([
      NOTE,
      NOTE,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe("changer de séance", () => {
  test("« et les suivantes » par défaut ; le texte part, « Annuler » le rend", async () => {
    await open(3, "mardi");
    await tap("Changer la séance");
    expect(find("Semaine 3 et les suivantes")!.attributes("aria-pressed")).toBe("true");
    expect(pane().findAll("[data-choice]").length).toBeLessThanOrEqual(3);
    await tap("Renfo B");
    expect(items("mar")).toEqual(["renfo-a", "renfo-a", ...Array(4).fill("renfo-b")]);
    expect(weeks()[2]!.days.mar?.note).toBeUndefined();
    expect(weeks()[1]!.days.mar?.note).toBe(NOTE);
    useProgrammeDrafts().undo("plan-a");
    await flushPromises();
    expect(items("mar")).toEqual(Array(6).fill("renfo-a"));
    expect(weeks()[2]!.days.mar?.note).toBe(NOTE);
  });

  test("« Semaine 3 seulement » n'en change qu'une ; Repos vide le jour", async () => {
    await open(3, "mardi");
    await tap("Changer la séance");
    await tap("Semaine 3 seulement");
    await tap("Renfo B");
    expect(items("mar")).toEqual([
      "renfo-a",
      "renfo-a",
      "renfo-b",
      "renfo-a",
      "renfo-a",
      "renfo-a",
    ]);
    await tap("Changer la séance");
    await tap("Semaine 3 seulement");
    await tap("Repos");
    expect(items("mar")[2]).toBe("");
    expect(pane().text()).toContain("Repos");
  });

  test("« Garder comme avant » ne change rien", async () => {
    await open(3, "mardi");
    await tap("Changer la séance");
    await tap("Garder comme avant");
    expect(find("Changer la séance")).toBeDefined();
    expect(useProgrammeDrafts().isDirty("plan-a")).toBe(false);
  });

  test("jour de repos : « Mettre une séance »", async () => {
    await open(2, "lundi");
    expect(pane().text()).toContain("Repos");
    await tap("Mettre une séance");
    await pane().get("[data-choice]").trigger("click");
    expect(items("lun").filter(Boolean)).toHaveLength(5);
    expect(items("lun")[0]).toBe("");
  });
});

describe("changer une dose", () => {
  test("séries 1, répétitions 1 sur les deux bornes, la semaine choisie seule", async () => {
    await open(3, "mardi");
    await bump("Plus, séries");
    await bump("Plus, fois");
    expect(doses("renfo-a", "p1")[2]).toMatchObject({ sets: 3, reps: [9, 11] });
    expect(doses("renfo-a", "p1")[1]).toEqual({ sets: 2, reps: [8, 10] });
    expect(doses("renfo-a", "p1")[3]).toEqual({ sets: 2, reps: [8, 10] });
  });

  test("tenue 5 s, durée 15 s, jamais sous un pas", async () => {
    await open(3, "mardi");
    await tap("Planche");
    await bump("Moins, secondes", 4);
    expect(doses("renfo-a", "p2")[2]).toMatchObject({ hold: 5 });
    await tap("Tapis");
    await bump("Plus, durée");
    expect(doses("renfo-a", "p3")[2]).toEqual({ duration: 45 });
    await bump("Moins, durée", 6);
    expect(doses("renfo-a", "p3")[2]).toEqual({ duration: 15 });
  });

  test("« Mettre pareil les semaines suivantes » étend jusqu'à la fin", async () => {
    await open(3, "mardi");
    expect(find("Mettre pareil")!.attributes("disabled")).toBeDefined();
    await bump("Plus, fois");
    await tap("Mettre pareil les semaines suivantes");
    expect(doses("renfo-a", "p1").map((d) => d!.reps)).toEqual([
      [8, 10],
      [8, 10],
      [9, 11],
      [9, 11],
      [9, 11],
      [9, 11],
    ]);
    expect(find("Mettre pareil")!.attributes("disabled")).toBeDefined();
  });

  test("une autre semaine s'ouvre au même endroit", async () => {
    await open(3, "mardi");
    await pane().get('button[aria-label^="Changer la semaine 5"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query).toMatchObject({ semaine: "5", jour: "mardi" });
    await bump("Plus, séries");
    expect(doses("renfo-a", "p1").map((d) => d!.sets)).toEqual([2, 2, 2, 2, 3, 2]);
  });

  test("« Moins » au minimum ne change rien et ne dit rien", async () => {
    await open(3, "mercredi");
    await bump("Moins, tours", 2);
    const past = useProgrammeDrafts().entry!.past.length;
    const before = useProgrammeDrafts().entry!.draft;
    useSeanceDrafts().dropUndo("programme:plan-a");
    await bump("Moins, tours");
    expect(useProgrammeDrafts().entry!.draft).toBe(before);
    expect(useProgrammeDrafts().entry!.past).toHaveLength(past);
    expect(useSeanceDrafts().toast).toBeNull();
    await bump("Moins, durée");
    const shortest = useProgrammeDrafts().entry!.draft;
    await bump("Moins, durée");
    expect(useProgrammeDrafts().entry!.draft).toBe(shortest);
  });

  test("tours : de 1 à 20, comme dans la note", async () => {
    await open(3, "mercredi");
    const count = () => weeks()[2]!.rounds?.tours?.t1 ?? 3;
    await bump("Plus, tours", 5);
    expect(count()).toBe(8);
    await bump("Plus, tours", 15);
    expect(count()).toBe(20);
    await bump("Moins, tours", 22);
    expect(count()).toBe(1);
    expect(weeks()[3]!.rounds?.tours?.t1 ?? 3).toBe(3);
  });

  test("activité : 5 min sur les deux bornes ; sans durée, « Donner une durée »", async () => {
    await open(3, "jeudi");
    expect(pane().text()).toContain("Combien de temps");
    await bump("Plus, min");
    expect(minutes("jeu")[2]).toEqual([25, 35]);
    await bump("Moins, min", 9);
    expect(minutes("jeu")[2]).toEqual([5, 15]);
    expect(minutes("jeu")[3]).toEqual([20, 30]);
    view.unmount();
    await open(3, "vendredi");
    await tap("Donner une durée");
    expect(minutes("ven")[2]).toEqual([30, 30]);
    expect(minutes("ven")[3]).toBeUndefined();
  });
});

describe("les avis du jour", () => {
  const changes = [{ seance: "renfo-a", step: "p1", dose: { sets: 4, reps: 12 } }];
  const blocks = [
    { weeks: 2, days, changes: [] },
    { weeks: 4, days, changes },
  ];

  test("la correction fait partir l'avis ; la hausse rappelle la règle", async () => {
    await open(3, "mardi", { blocks });
    expect(pane().text()).toContain("La marche est haute");
    expect(pane().text()).toContain("Seulement après deux fois réussies, sans douleur.");
    await tap("Mettre 3 ×");
    expect(pane().text()).not.toContain("La marche est haute");
  });

  test("« C'est voulu » garde sa clé dans la note", async () => {
    await open(3, "mardi", { blocks });
    await tap("C'est voulu");
    expect(useProgrammeDrafts().entry!.draft.voulu).toEqual(["hausse:renfo-a/p1:s3"]);
    expect(pane().text()).not.toContain("La marche est haute");
    expect(pane().text()).toContain("Plus que les semaines d'avant.");
  });
});
