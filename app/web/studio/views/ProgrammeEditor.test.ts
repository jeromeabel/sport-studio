// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref, toRaw } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { readState } from "../../../node/studio-state";
import type { StudioState } from "../api";
import type { PhoneTarget } from "../phone";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import ProgrammeEditor from "./ProgrammeEditor.vue";

vi.mock("../api", () => ({
  getState: vi.fn(),
  saveNote: vi.fn(),
  deleteNote: vi.fn(),
  carryPlan: vi.fn(),
  carry: vi.fn(),
  saveProgrammeDraft: vi.fn(),
  acceptProgramme: vi.fn(),
  closeProposition: vi.fn(),
}));
const api = await import("../api");

const PATH = "data/programmes/demo.md";
const state: StudioState = await readState("app/demo/studio");

const Stub = { template: "<div />" };
const phone = ref<PhoneTarget>({ kind: "accueil" });

// Démonter entre les tests : un éditeur resté monté garderait son écouteur beforeunload.
enableAutoUnmount(afterEach);

async function mountEditor(slug: string | null, query = "") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/programmes", name: "studio-programmes", component: Stub },
      { path: "/studio/programmes/_nouveau", name: "studio-programme-new", component: Stub },
      { path: "/studio/programmes/:slug", name: "studio-programme", component: Stub },
    ],
  });
  await router.push(slug ? `/studio/programmes/${slug}` : `/studio/programmes/_nouveau${query}`);
  await router.isReady();
  const store = useStudioStore();
  store.state = structuredClone(state);
  const w = mount(ProgrammeEditor, {
    props: { slug },
    global: { plugins: [router], provide: { studioPhoneTarget: phone } },
  });
  await flushPromises();
  return { w, router };
}

type Wrapper = Awaited<ReturnType<typeof mountEditor>>["w"];
const block = (w: Wrapper, i: number) => w.findAll("[data-testid=block]")[i]!;
const mainButtons = (w: Wrapper, bi: number, day: string) =>
  block(w, bi)
    .findAll(`[data-template-day="${day}"] [data-action=main]`)
    .map((b) => b.attributes("aria-pressed"));

// La démo (début 2026-11-30, 4 semaines) est terminée à partir du 2026-12-28.
const finished = () => vi.spyOn(studioClock, "today").mockReturnValue("2027-01-04");
afterEach(() => vi.mocked(studioClock.today).mockRestore?.());

beforeEach(() => {
  vi.spyOn(studioClock, "today").mockReturnValue("2026-12-01");
  setActivePinia(createPinia());
  vi.mocked(api.getState).mockResolvedValue({ ok: true, data: structuredClone(state) });
  vi.mocked(api.saveNote).mockReset();
  vi.mocked(api.carryPlan).mockReset();
  vi.mocked(api.carryPlan).mockResolvedValue({
    ok: true,
    data: { allowed: false, reason: "programme en cours jusqu'au 27/12" },
  });
});

describe("ProgrammeEditor : page réordonnée", () => {
  test("titre = nom, résumé, lien « Autres programmes »", async () => {
    const { w } = await mountEditor("demo");
    expect(w.find("h1").text()).toBe("Démo");
    expect(w.text()).toContain(
      "4 semaines · du lundi 30 novembre au dimanche 27 décembre 2026 · objectif : régularité",
    );
    const other = w.findAll("a").find((a) => a.text() === "Autres programmes")!;
    expect(other.attributes("href")).toBe("/studio/programmes");
  });

  test("grille en tête, puis blocs et changements, puis Identité, Règles, Niveaux repliés", async () => {
    const { w } = await mountEditor("demo");
    const html = w.html();
    const at = (s: string) => html.indexOf(s);
    expect(at('data-testid="grid"')).toBeGreaterThan(-1);
    expect(at('data-testid="grid"')).toBeLessThan(at("Blocs et changements"));
    const folded = w.findAll("details[data-fold]");
    expect(folded.map((d) => d.find("summary").text().split(" ")[0])).toEqual([
      "Identité",
      "Règles",
      "Niveaux",
    ]);
    for (const d of folded) expect(d.attributes("open")).toBeUndefined();
    expect(folded[0]!.find("summary").text()).toContain(
      "Démo · début lundi 30 novembre · 4 semaines · objectif : régularité",
    );
    expect(folded[1]!.find("summary").text()).toContain(
      "1 règle · Séries : Finir avec 1 à 2 répétitions en réserve",
    );
    expect(folded[2]!.find("summary").text()).toContain(
      "report des niveaux d'un programme à l'autre",
    );
  });

  test("blocs et changements : phrase, semaine type, changement avec la dose d'avant", async () => {
    const { w } = await mountEditor("demo");
    const s = w.find("[data-testid=blocks]");
    expect(s.text()).toContain("La séance est la base ; chaque bloc s'ajoute au précédent");
    expect(block(w, 0).find("summary").text()).toContain(
      "semaines 1 et 2 · semaine type : lundi, mercredi, jeudi, samedi",
    );
    expect(block(w, 1).find("summary").text()).toContain(
      "semaines 3 et 4 · semaine type : lundi, jeudi · 1 changement",
    );
    expect(block(w, 1).find('[data-change="renfo-demo/planche"]').text()).toContain(
      "Renfo démo › Planche 2 × 40 s, repos 60 s · avant : 2 × 30 s, repos 60 s",
    );
  });

  test("adresse tapée : l'état arrive après le montage, aujourd'hui s'ouvre quand même", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/studio/programmes", name: "studio-programmes", component: Stub },
        { path: "/studio/programmes/:slug", name: "studio-programme", component: Stub },
      ],
    });
    await router.push("/studio/programmes/demo");
    await router.isReady();
    const w = mount(ProgrammeEditor, {
      props: { slug: "demo" },
      global: { plugins: [router], provide: { studioPhoneTarget: phone } },
    });
    await flushPromises();
    useStudioStore().state = structuredClone(state);
    await flushPromises();
    expect(w.find("[data-testid=day-panel]").text()).toContain("Mardi 1 décembre");
  });

  test("minuit passé : le jour ouvert d'office suit, fermé après la fin du programme", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      const { w } = await mountEditor("demo");
      expect(w.find("[data-testid=day-panel]").text()).toContain("Mardi 1 décembre");
      vi.mocked(studioClock.today).mockReturnValue("2026-12-02");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      expect(w.find("[data-testid=day-panel]").text()).toContain("Mercredi 2 décembre");
      expect(phone.value).toEqual({ kind: "jour", date: "2026-12-02" });

      vi.mocked(studioClock.today).mockReturnValue("2026-12-27");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      vi.mocked(studioClock.today).mockReturnValue("2026-12-28");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      expect(w.find("[data-testid=day-panel]").exists()).toBe(false);
      expect(phone.value).toEqual({ kind: "accueil" });
    } finally {
      vi.useRealTimers();
    }
  });

  test("minuit passé : un jour ouvert à la main reste ouvert", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      const { w } = await mountEditor("demo");
      await w.find('[data-testid="grid"] [data-date="2026-12-14"]').trigger("click");
      vi.mocked(studioClock.today).mockReturnValue("2026-12-02");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      expect(w.find("[data-testid=day-panel]").text()).toContain("Lundi 14 décembre");
    } finally {
      vi.useRealTimers();
    }
  });

  test("clic sur une case : panneau du jour à droite, cible du téléphone = ce jour", async () => {
    const { w } = await mountEditor("demo");
    await w.find('[data-testid="grid"] [data-date="2026-12-14"]').trigger("click");
    const panel = w.find("[data-testid=day-panel]");
    expect(panel.text()).toContain("Lundi 14 décembre");
    expect(panel.text()).toContain("Semaine 3 · bloc 2 (semaines 3 et 4)");
    expect(w.find('[data-testid="grid"] [data-date="2026-12-14"]').attributes("aria-pressed")).toBe(
      "true",
    );
    expect(phone.value).toEqual({ kind: "jour", date: "2026-12-14" });
  });

  test("jour modifié : barre de la page « Modifié », rien dans le panneau, « Enregistrer » plein", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w } = await mountEditor("demo");
    const save = () => w.find("[data-testid=save]");
    expect(save().attributes("disabled")).toBeDefined();
    expect(w.text()).toContain("Aucune modification");

    // Aujourd'hui (mardi 1er décembre) est ouvert d'office.
    const note = w.find("[data-testid=day-panel] [data-field=note]");
    await note.setValue("tranquille");
    await note.trigger("change");

    expect(w.text()).toContain("Modifié");
    expect(w.find("[data-testid=day-panel]").text()).not.toContain("Modifié");
    expect(w.find("[data-testid=day-panel] [data-testid=save]").exists()).toBe(false);
    expect(save().attributes("disabled")).toBeUndefined();
    expect(save().classes()).toContain("bg-primary");

    await w.find("form").trigger("submit");
    await flushPromises();
    const req = vi.mocked(api.saveNote).mock.calls[0]![0];
    const days = (req.data as { blocks: { days: Record<string, { note?: string }> }[] }).blocks[0]!
      .days;
    expect(days.mar).toMatchObject({ note: "tranquille" });
  });
});

describe("ProgrammeEditor", () => {
  test("ajouter un bloc met à jour le total de semaines affiché", async () => {
    const { w } = await mountEditor("demo");
    expect(w.find("[data-testid=total-weeks]").text()).toContain("4");
    await w.find("[data-action=add-block]").trigger("click");
    expect(w.findAll("[data-testid=block]")).toHaveLength(3);
    expect(w.find("[data-testid=total-weeks]").text()).toContain("5");
    await block(w, 2).find("[data-field=block-weeks]").setValue("3");
    expect(w.find("[data-testid=total-weeks]").text()).toContain("7");
  });

  test("« principal » sur le second élément du jour retire la marque du premier", async () => {
    const { w } = await mountEditor("demo");
    expect(mainButtons(w, 0, "jeu")).toEqual(["true", "false"]);
    await block(w, 0).findAll('[data-template-day="jeu"] [data-action=main]')[1]!.trigger("click");
    expect(mainButtons(w, 0, "jeu")).toEqual(["false", "true"]);
  });

  test("« Reporter les niveaux » désactivé avec la raison quand le report est refusé", async () => {
    const { w } = await mountEditor("demo");
    const button = w.find("[data-action=carry]");
    expect(button.attributes("disabled")).toBeDefined();
    expect(w.find("[data-testid=carry-reason]").text()).toContain(
      "programme en cours jusqu'au 27/12",
    );
    expect(api.carryPlan).not.toHaveBeenCalled();
  });

  test("« Reporter les niveaux » désactivé tant que le formulaire n'est pas enregistré", async () => {
    finished();
    vi.mocked(api.carryPlan).mockResolvedValue({
      ok: true,
      data: {
        allowed: true,
        updates: [
          {
            seance: "renfo-demo",
            step: "planche",
            before: { sets: 2, hold: 30, rest: 60 },
            after: { sets: 2, hold: 40, rest: 60 },
          },
        ],
        affected: [],
      },
    });
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w } = await mountEditor("demo");
    expect(w.find("[data-action=carry]").attributes("disabled")).toBeUndefined();
    await w.find("[data-field=goal]").setValue("Autre objectif");
    expect(w.find("[data-action=carry]").attributes("disabled")).toBeDefined();
    expect(w.find("[data-testid=carry-reason]").text()).toBe("Enregistrer d'abord le programme");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalled();
    expect(w.find("[data-action=carry]").attributes("disabled")).toBeUndefined();
    expect(w.find("[data-testid=carry-reason]").exists()).toBe(false);
  });

  test("supprimer le bloc 1 désactivé tant que le bloc 2 a des changements", async () => {
    const { w } = await mountEditor("demo");
    expect(block(w, 0).find("[data-action=remove-block]").attributes("disabled")).toBeDefined();
    expect(block(w, 0).find("[data-testid=remove-block-reason]").text()).toContain(
      "bloc 2 a des changements",
    );
    expect(block(w, 1).find("[data-action=remove-block]").attributes("disabled")).toBeUndefined();
    await block(w, 1).find("[data-action=remove-change]").trigger("click");
    expect(block(w, 0).find("[data-action=remove-block]").attributes("disabled")).toBeUndefined();
  });

  test("changement : la dose est pré-remplie par celle du bloc précédent", async () => {
    const { w } = await mountEditor("demo");
    const b2 = block(w, 1);
    await b2.find("[data-field=change-seance]").setValue("renfo-demo");
    await b2.find("[data-field=change-step]").setValue("pont");
    await b2.find("[data-action=add-change]").trigger("click");
    const added = block(w, 1).find('[data-change="renfo-demo/pont"]');
    expect((added.find("[data-field=reps]").element as HTMLInputElement).value).toBe("12");
    expect((added.find("[data-field=sets]").element as HTMLInputElement).value).toBe("2");
  });

  test("enregistrer : weeks calculé, base de la note, 422 affiché une seule fois", async () => {
    const error = "data/programmes/demo.md : bloc 2 : étape renfo-demo/x introuvable";
    vi.mocked(api.saveNote).mockResolvedValue({ ok: false, status: 422, error, errors: [error] });
    const { w } = await mountEditor("demo");
    await w.find("[data-action=add-block]").trigger("click");
    await w.find("form").trigger("submit");
    await flushPromises();
    const req = vi.mocked(api.saveNote).mock.calls[0]![0];
    expect(req).toMatchObject({ kind: "programme", slug: "demo", base: state.versions[PATH] });
    expect((req.data as { weeks: number }).weeks).toBe(5);
    const alert = w.find("[data-testid=save-errors]").text();
    expect(alert.split("introuvable").length - 1).toBe(1);
  });

  test("nouveau à la suite de demo : lundi suivant la fin, un bloc sans changes", async () => {
    finished();
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w, router } = await mountEditor(null, "?suite=demo");
    expect((w.find("[data-field=start]").element as HTMLSelectElement).value).toBe("2026-12-28");
    expect(w.findAll("[data-testid=block]")).toHaveLength(1);
    expect(w.find("[data-testid=total-weeks]").text()).toContain("2");
    await w.find("[data-action=carry]").trigger("click");
    await flushPromises();
    expect(api.carryPlan).toHaveBeenCalledWith("demo");
    await w.find("form").trigger("submit");
    await flushPromises();
    const req = vi.mocked(api.saveNote).mock.calls[0]![0];
    expect(req).toMatchObject({ kind: "programme", slug: "demo-suite", base: null });
    expect((req.data as { blocks: object[] }).blocks[0]!).not.toHaveProperty("changes");
    expect(router.currentRoute.value.fullPath).toBe("/studio/programmes/demo-suite");
  });
});

async function mountRouted(slug: string | null, query = "") {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/studio/programmes", name: "studio-programmes", component: Stub },
      {
        path: "/studio/programmes/_nouveau",
        name: "studio-programme-new",
        component: ProgrammeEditor,
        props: { slug: null },
      },
      {
        path: "/studio/programmes/:slug",
        name: "studio-programme",
        component: ProgrammeEditor,
        props: (r) => ({ slug: String(r.params.slug) }),
      },
    ],
  });
  await router.push(slug ? `/studio/programmes/${slug}` : `/studio/programmes/_nouveau${query}`);
  await router.isReady();
  useStudioStore().state = structuredClone(state);
  const w = mount(RouterView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

describe("ProgrammeEditor : garde de sortie", () => {
  const confirm = vi.fn();
  beforeEach(() => {
    confirm.mockReset();
    vi.stubGlobal("confirm", confirm);
  });
  afterEach(() => vi.unstubAllGlobals());

  test("modifié : confirmation, refus → reste", async () => {
    const { w, router } = await mountRouted("demo");
    await w.find("[data-field=goal]").setValue("Autre objectif");
    confirm.mockReturnValue(false);
    await router.push("/studio/programmes");
    expect(confirm).toHaveBeenCalledWith("Modifications non enregistrées. Quitter quand même ?");
    expect(router.currentRoute.value.fullPath).toBe("/studio/programmes/demo");
  });

  test("création enregistrée : ouverture du programme sans confirmation", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w, router } = await mountRouted(null, "?suite=demo");
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.fullPath).toBe("/studio/programmes/demo-suite");
  });

  test("deux jours jambes d'affilée : avertissement sous le 2e jour, enregistrement possible", async () => {
    vi.mocked(api.saveNote).mockResolvedValue({ ok: true, data: structuredClone(state) });
    const { w } = await mountEditor("demo");
    const day = (d: string) => block(w, 0).find(`[data-template-day="${d}"]`);
    expect(w.text()).not.toContain("viser 48 h");
    // renfo-demo contient « pont-fessier » (zone fessiers) : lun + mar = deux jours durs.
    await day("mar").find("[data-field=add-item]").setValue("s:renfo-demo");
    expect(day("mar").find("[role=note]").text()).toContain("viser 48 h");
    expect(day("lun").find("[role=note]").exists()).toBe(false);

    expect(w.find("[data-testid=save]").attributes("disabled")).toBeUndefined();
    await w.find("form").trigger("submit");
    await flushPromises();
    expect(api.saveNote).toHaveBeenCalledTimes(1);
  });
});

describe("ProgrammeEditor : relecture d'une proposition de programme", () => {
  const PROP = "data/propositions/2026-12-15-suite.md";
  const SEANCE_PROP = "2026-12-15-mobilite-a";
  const proposedBlock = {
    weeks: 2,
    days: {
      lun: { items: [{ seance: "mobilite-a", main: true }] },
      jeu: { items: [{ seance: "renfo-demo", main: true }] },
    },
    changes: [],
  };
  const mobiliteA = {
    title: "Mobilité A",
    phases: [{ title: "Corps", steps: [{ id: "a", label: "Cercles de hanches" }] }],
  };
  const seanceNote = (status: "open" | "done" = "open") => ({
    path: `data/propositions/${SEANCE_PROP}.md`,
    slug: SEANCE_PROP,
    text: "",
    body: "",
    errors: [],
    blocking: [],
    proposition: {
      kind: "seance" as const,
      date: "2026-12-15",
      status,
      summary: "Mobilité des hanches",
      slug: "mobilite-a",
      sources: [],
      seance: structuredClone(mobiliteA),
    },
  });
  const programmeNote = (over: Record<string, unknown> = {}) => ({
    path: PROP,
    slug: "2026-12-15-suite",
    text: "",
    body: "",
    errors: [],
    blocking: [],
    proposition: {
      kind: "programme" as const,
      date: "2026-12-15",
      status: "open" as const,
      summary: "Bloc suivant : hanches",
      programme: "demo",
      suite: { blocks: [structuredClone(proposedBlock)] },
      seances: [SEANCE_PROP],
      repartition: [
        { objectif: "souplesse-hanches", ou: ["mobilite-a"] },
        { objectif: "entretien-cardio", ou: ["renfo-demo", "marche"] },
      ],
      sources: [{ text: "Progression lente", ref: "savoir/progression" }],
      ...over,
    },
  });
  const reviewState = (notes: unknown[] = [programmeNote(), seanceNote()]): StudioState => {
    const s = structuredClone(state);
    s.propositions = notes as never;
    s.versions = { ...s.versions, [PROP]: "p1" };
    return s;
  };

  async function mountReview(initial = reviewState(), today = "2026-12-16") {
    // Mercredi de la semaine 3 : semaines 1 à 3 gardées (bloc 2 coupé), la suite dès la semaine 4.
    vi.mocked(studioClock.today).mockReturnValue(today);
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/studio/propositions", name: "studio-propositions", component: Stub },
        {
          path: "/studio/propositions/:slug/programme",
          name: "studio-proposition-programme",
          component: ProgrammeEditor,
          props: (r) => ({ slug: null, proposition: String(r.params.slug) }),
        },
        { path: "/studio/propositions/:slug/seance", component: Stub },
        { path: "/studio/programmes", name: "studio-programmes", component: Stub },
        { path: "/studio/programmes/:slug", name: "studio-programme", component: Stub },
      ],
    });
    await router.push("/studio/propositions/2026-12-15-suite/programme");
    await router.isReady();
    useStudioStore().state = structuredClone(initial);
    const w = mount(RouterView, {
      global: { plugins: [router], provide: { studioPhoneTarget: phone } },
    });
    await flushPromises();
    return { w, router };
  }
  beforeEach(() => {
    vi.mocked(api.saveProgrammeDraft).mockReset();
    vi.mocked(api.acceptProgramme).mockReset();
    vi.mocked(api.closeProposition).mockReset();
  });

  type W = Awaited<ReturnType<typeof mountReview>>["w"];
  const review = (w: W) => w.get("[data-testid=programme-review]");
  const accept = (w: W) => w.get("[data-testid=accept]");

  test("fil Propositions ; formulaire = programme proposé, semaines 4 et 5 marquées proposées", async () => {
    const { w } = await mountReview();
    const crumb = w.get('nav[aria-label="Fil d\'Ariane"]');
    expect(crumb.get("a").text()).toBe("Propositions");
    expect(crumb.get("a").attributes("href")).toBe("/studio/propositions");
    expect(w.findAll("[data-testid=block]")).toHaveLength(3);
    expect(w.get("[data-testid=total-weeks]").text()).toContain("5");
    const proposed = w
      .findAll("[data-week]")
      .filter((r) => r.attributes("data-proposed") !== undefined)
      .map((r) => r.attributes("data-week"));
    expect(proposed).toEqual(["4", "5"]);
  });

  test("bandeau : séance à relire (lien), répartition (ids), sources ; « Accepter » désactivé", async () => {
    const { w } = await mountReview();
    const r = review(w);
    expect(r.text()).toContain("Séances à relire d'abord");
    const link = r.findAll("a").find((a) => a.text() === "Mobilité A")!;
    expect(link.attributes("href")).toBe(`/studio/propositions/${SEANCE_PROP}/seance`);
    const lines = r.findAll("[data-testid=repartition] li").map((li) => li.text());
    expect(lines).toEqual([
      "souplesse-hanches — mobilite-a",
      "entretien-cardio — renfo-demo, marche",
    ]);
    expect(r.get("[data-testid=sources]").text()).toContain("Progression lente");
    expect(r.get("[data-testid=sources]").text()).toContain("savoir/progression");
    expect(accept(w).attributes("disabled")).toBeDefined();
    expect(accept(w).attributes("data-variant")).toBe("default");
  });

  test("la séance acceptée au studio : la liste se vide, « Accepter » s'active", async () => {
    const { w } = await mountReview();
    const store = useStudioStore();
    const next = structuredClone(toRaw(store.state!));
    next.studio.seances.push({ ...structuredClone(mobiliteA), slug: "mobilite-a", notes: "" });
    store.state = next;
    await flushPromises();
    expect(review(w).text()).not.toContain("Séances à relire d'abord");
    expect(accept(w).attributes("disabled")).toBeUndefined();
  });

  test("séance refusée ou renommée : message exact, « Accepter » désactivé", async () => {
    const { w } = await mountReview(reviewState([programmeNote(), seanceNote("done")]));
    expect(review(w).text()).toContain(
      "Mobilité A : séance refusée ou renommée — demander une révision au coach",
    );
    expect(accept(w).attributes("disabled")).toBeDefined();
  });

  test("proposition de séance introuvable : « <id> : proposition introuvable »", async () => {
    const { w } = await mountReview(reviewState([programmeNote({ seances: ["absente"] })]));
    expect(review(w).text()).toContain("absente : proposition introuvable");
    expect(accept(w).attributes("disabled")).toBeDefined();
  });

  test("programme visé introuvable : raison affichée, « Accepter » désactivé", async () => {
    const { w } = await mountReview(
      reviewState([programmeNote({ programme: "absent", seances: [] })]),
    );
    expect(review(w).text()).toContain("programme « absent » introuvable");
    expect(accept(w).attributes("disabled")).toBeDefined();
  });

  test("blocs gardés en lecture seule, bloc proposé éditable", async () => {
    const { w } = await mountReview();
    const fieldsets = w.findAll("[data-testid=block] > fieldset");
    expect(fieldsets.map((f) => f.attributes("disabled") !== undefined)).toEqual([
      true,
      true,
      false,
    ]);
    expect(w.findAll("[data-testid=block]")[0]!.text()).toContain("Bloc gardé");
  });

  test("jour d'une semaine gardée : panneau en lecture seule ; semaine proposée : éditable", async () => {
    const { w } = await mountReview();
    // Aujourd'hui (semaine 3, bloc gardé) est ouvert d'office.
    expect(w.get('[data-date="2026-12-16"]').attributes("aria-pressed")).toBe("true");
    expect(w.find("[data-testid=day-readonly]").exists()).toBe(true);
    await w.get('[data-date="2026-12-21"]').trigger("click");
    await flushPromises();
    expect(w.find("[data-testid=day-readonly]").exists()).toBe(false);
  });

  test("« Accepter » : blocs proposés seulement, versions, puis le programme", async () => {
    const accepted = structuredClone(state);
    vi.mocked(api.acceptProgramme).mockResolvedValue({
      ok: true,
      data: { state: accepted, slug: "demo" },
    });
    const s = reviewState([programmeNote({ seances: [] })]);
    const { w, router } = await mountReview(s);
    await accept(w).trigger("click");
    await flushPromises();
    const [slug, req] = vi.mocked(api.acceptProgramme).mock.calls[0]!;
    expect(slug).toBe("2026-12-15-suite");
    expect(req.base).toBe("p1");
    expect(req.programmeBase).toBe(state.versions[PATH]);
    expect(req.complet).toBeUndefined();
    expect(req.blocks).toHaveLength(1);
    expect(req.blocks![0]).toMatchObject({ weeks: 2, days: proposedBlock.days });
    expect(router.currentRoute.value.fullPath).toBe("/studio/programmes/demo");
  });

  test("programme modifié ailleurs après remplissage : « Accepter » envoie l'ancienne version (409)", async () => {
    vi.mocked(api.acceptProgramme).mockResolvedValue({
      ok: false,
      status: 409,
      error: `${PATH} : note modifiée ailleurs, recharger`,
    });
    const { w } = await mountReview(reviewState([programmeNote({ seances: [] })]));
    await w.findAll("[data-field=block-weeks]")[2]!.setValue("3");
    const store = useStudioStore();
    const next = structuredClone(toRaw(store.state!));
    next.versions = { ...next.versions, [PATH]: "programme-modifie" };
    store.state = next;
    await flushPromises();
    await accept(w).trigger("click");
    await flushPromises();
    const [, req] = vi.mocked(api.acceptProgramme).mock.calls[0]!;
    expect(req.programmeBase).toBe(state.versions[PATH]);
    expect(req.blocks?.map((b) => b.weeks)).toEqual([3]);
    expect(w.find("[data-testid=modified-banner]").exists()).toBe(true);
  });

  test("programme modifié ailleurs, formulaire intact : rempli à nouveau, nouvelle version", async () => {
    vi.mocked(api.acceptProgramme).mockResolvedValue({
      ok: true,
      data: { state: structuredClone(state), slug: "demo" },
    });
    const { w } = await mountReview(reviewState([programmeNote({ seances: [] })]));
    const store = useStudioStore();
    const next = structuredClone(toRaw(store.state!));
    next.versions = { ...next.versions, [PATH]: "programme-modifie" };
    store.state = next;
    await flushPromises();
    await accept(w).trigger("click");
    await flushPromises();
    expect(vi.mocked(api.acceptProgramme).mock.calls[0]![1].programmeBase).toBe(
      "programme-modifie",
    );
  });

  test("semaine franchie après remplissage : blocs gardés et envoyés inchangés", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    try {
      vi.mocked(api.acceptProgramme).mockResolvedValue({
        ok: true,
        data: { state: structuredClone(state), slug: "demo" },
      });
      // Semaine 2 : seul le bloc 1 est gardé ; le passage en semaine 3 ne change pas le formulaire.
      const { w } = await mountReview(reviewState([programmeNote({ seances: [] })]), "2026-12-09");
      const readonly = () =>
        w
          .findAll("[data-testid=block] > fieldset")
          .map((f) => f.attributes("disabled") !== undefined);
      expect(readonly()).toEqual([true, false]);
      vi.mocked(studioClock.today).mockReturnValue("2026-12-16");
      vi.advanceTimersByTime(60_000);
      await flushPromises();
      expect(readonly()).toEqual([true, false]);
      await accept(w).trigger("click");
      await flushPromises();
      const [, req] = vi.mocked(api.acceptProgramme).mock.calls[0]!;
      expect(req.blocks?.map((b) => b.weeks)).toEqual([2]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("« Accepter » refusé par le serveur (422) : messages affichés", async () => {
    vi.mocked(api.acceptProgramme).mockResolvedValue({
      ok: false,
      status: 422,
      error: "bloc 1 : objectif « souplesse-hanches » non travaillé",
    });
    const { w } = await mountReview(reviewState([programmeNote({ seances: [] })]));
    await accept(w).trigger("click");
    await flushPromises();
    expect(w.get("[data-testid=save-errors]").text()).toContain(
      "bloc 1 : objectif « souplesse-hanches » non travaillé",
    );
  });

  test("« Enregistrer » d'un bloc proposé modifié : brouillon, blocs proposés seulement", async () => {
    vi.mocked(api.saveProgrammeDraft).mockResolvedValue({ ok: true, data: reviewState() });
    const { w } = await mountReview();
    await w.findAll("[data-field=block-weeks]")[2]!.setValue("3");
    expect(w.get("[data-testid=save]").attributes("data-variant")).toBe("outline");
    await w.get("form#pr-form").trigger("submit");
    await flushPromises();
    const [slug, req] = vi.mocked(api.saveProgrammeDraft).mock.calls[0]!;
    expect(slug).toBe("2026-12-15-suite");
    expect(req).toMatchObject({ base: "p1" });
    expect(req.blocks?.map((b) => b.weeks)).toEqual([3]);
  });

  test("« Refuser » : la proposition est close, retour aux propositions", async () => {
    vi.mocked(api.closeProposition).mockResolvedValue({ ok: true, data: reviewState() });
    const { w, router } = await mountReview();
    await w.get("[data-action=refuse]").trigger("click");
    await flushPromises();
    expect(api.closeProposition).toHaveBeenCalledWith("2026-12-15-suite", { base: "p1" });
    expect(router.currentRoute.value.fullPath).toBe("/studio/propositions");
  });

  test("complet : « Enregistrer » envoie le programme entier", async () => {
    vi.mocked(api.saveProgrammeDraft).mockResolvedValue({ ok: true, data: reviewState() });
    const complet = {
      name: "Hiver",
      start: "2026-12-21",
      weeks: 2,
      goal: "Souplesse",
      rules: [],
      blocks: [structuredClone(proposedBlock)],
    };
    const { w } = await mountReview(
      reviewState([programmeNote({ programme: "hiver", suite: undefined, complet, seances: [] })]),
    );
    expect(w.get("h1").text()).toBe("Hiver");
    expect(w.findAll("[data-proposed]").length).toBe(2);
    await w.get("[data-field=goal]").setValue("Hanches");
    await w.get("form#pr-form").trigger("submit");
    await flushPromises();
    const [, req] = vi.mocked(api.saveProgrammeDraft).mock.calls[0]!;
    expect(req.blocks).toBeUndefined();
    expect(req.complet).toMatchObject({ name: "Hiver", goal: "Hanches", weeks: 2 });
  });
});
