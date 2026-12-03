// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { ref } from "vue";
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
