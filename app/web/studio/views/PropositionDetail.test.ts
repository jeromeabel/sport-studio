// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { PropositionNote } from "../../../domain/proposition";
import { readState } from "../../../node/studio-state";
import type { StudioState } from "../api";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import PropositionDetail from "./PropositionDetail.vue";

vi.mock("../api", () => ({
  getState: vi.fn(),
  decideItem: vi.fn(),
  applyProposition: vi.fn(),
  closeProposition: vi.fn(),
  seanceFromProposition: vi.fn(),
}));
const api = await import("../api");

enableAutoUnmount(afterEach);

const POINT = "data/propositions/2026-11-10-point.md";
const SEANCE = "data/propositions/2026-11-10-mobilite.md";

const point = (over: Partial<Record<string, unknown>> = {}, status = "open"): PropositionNote => ({
  path: POINT,
  slug: "2026-11-10-point",
  text: "",
  body: "",
  errors: [],
  blocking: [],
  proposition: {
    kind: "point",
    date: "2026-11-10",
    status,
    summary: "Point de la semaine 2",
    programme: "demo",
    since: "2026-11-03",
    items: [
      {
        id: "i1",
        seance: "renfo-demo",
        step: "planche",
        action: "up",
        from: { sets: 2, hold: 30, rest: 60 },
        to: { sets: 2, hold: 40, rest: 60 },
        why: "Deux séances propres",
        refs: [],
        ...over,
      },
    ],
  } as PropositionNote["proposition"],
});

const soignant = (): PropositionNote => {
  const n = point();
  if (n.proposition?.kind === "point") {
    n.proposition.items = [
      {
        id: "i1",
        seance: "renfo-demo",
        step: "gainage",
        action: "soignant",
        why: "Pause à valider",
        refs: [],
      },
    ];
  }
  return n;
};

const seanceNote = (): PropositionNote => ({
  path: SEANCE,
  slug: "2026-11-10-mobilite",
  text: "",
  body: "",
  errors: [],
  blocking: [],
  proposition: {
    kind: "seance",
    date: "2026-11-10",
    status: "open",
    summary: "Séance mobilité",
    slug: "mobilite",
    seance: {
      title: "Mobilité",
      phases: [{ title: "Corps", steps: [{ id: "a", label: "Cercles", detail: "10 cercles" }] }],
    },
    sources: [{ text: "Source globale" }, { step: "a", text: "Source de l'étape" }],
  } as PropositionNote["proposition"],
});

const CONSEIL = "data/propositions/2026-11-10-conseils.md";
const VIEUX = "data/conseils/vieux.md";
const conseilNote = (
  items: Record<string, unknown>[] = [],
  errors: string[] = [],
): PropositionNote => ({
  path: CONSEIL,
  slug: "2026-11-10-conseils",
  text: "",
  body: "",
  errors,
  blocking: [],
  proposition: {
    kind: "conseil",
    date: "2026-11-10",
    status: "open",
    summary: "Conseils de la semaine",
    items: [
      {
        id: "c1",
        action: "add",
        anchor: { exercice: "planche" },
        text: "Souffler en montant",
        why: "Première semaine",
        refs: [],
      },
      { id: "c2", action: "deactivate", target: "vieux", why: "Acquis", refs: [] },
    ].map((it, i) => ({ ...it, ...(items[i] ?? {}) })),
  } as PropositionNote["proposition"],
});

const base: StudioState = await readState("app/demo/studio");

function stateWith(notes: PropositionNote[]): StudioState {
  const s = structuredClone(base);
  s.propositions = notes;
  s.journal = [];
  for (const n of notes) s.versions[n.path] = "v1";
  s.versions["data/programmes/demo.md"] = "p1";
  // Programme démarré le 2026-11-02 : le 2026-11-10 est en semaine 2.
  s.studio.programmes = s.studio.programmes.map((g) =>
    g.slug === "demo" ? { ...g, start: "2026-11-02" } : g,
  );
  return s;
}

async function mountDetail(notes: PropositionNote[], slug = notes[0]!.slug) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/studio/propositions",
        name: "studio-propositions",
        component: { template: "<div />" },
      },
      { path: "/studio/seances/:slug", name: "studio-seance", component: { template: "<div />" } },
      {
        path: "/studio/propositions/:slug/seance",
        name: "studio-proposition-seance",
        component: { template: "<div />" },
      },
      {
        path: "/studio/propositions/:slug/programme",
        name: "studio-proposition-programme",
        component: { template: "<div />" },
      },
    ],
  });
  await router.push("/studio/propositions");
  await router.isReady();
  const store = useStudioStore();
  store.state = stateWith(notes);
  const w = mount(PropositionDetail, { props: { slug }, global: { plugins: [router] } });
  await flushPromises();
  return { w, router, store };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.spyOn(studioClock, "today").mockReturnValue("2026-11-10");
  for (const f of [
    api.decideItem,
    api.applyProposition,
    api.closeProposition,
    api.seanceFromProposition,
  ]) {
    vi.mocked(f).mockReset();
  }
  vi.mocked(api.getState).mockResolvedValue({ ok: true, data: stateWith([point()]) });
});

const decided = (decision: string, final?: unknown): PropositionNote =>
  point({ decision, ...(final ? { final } : {}) });

describe("PropositionDetail", () => {
  test("soignant → seul bouton Vu, aucun DoseFields", async () => {
    const { w } = await mountDetail([soignant()]);
    const buttons = w.findAll("[data-testid=point-item] button").map((b) => b.text());
    expect(buttons).toEqual(["Vu"]);
    expect(w.find("fieldset").exists()).toBe(false);
    expect(w.find("[data-testid=doses]").exists()).toBe(false);
    expect(w.text()).toContain("voir avec le soignant");
  });

  test("Appliquer désactivé tant qu'un item n'est pas décidé", async () => {
    const { w } = await mountDetail([point()]);
    expect(w.find("[data-action=apply]").attributes("disabled")).toBeDefined();
    expect(w.find("[data-action=close]").exists()).toBe(false);
    const { w: w2 } = await mountDetail([decided("accepted")]);
    expect(w2.find("[data-action=apply]").attributes("disabled")).toBeUndefined();
    expect(w2.find("[data-action=close]").exists()).toBe(true);
  });

  test('libellé Appliquer contient "semaine 3 (lundi 16/11)"', async () => {
    const { w } = await mountDetail([decided("accepted")]);
    expect(w.find("[data-action=apply]").text()).toContain("semaine 3 (lundi 16/11)");
  });

  test("Accepter envoie decision accepted avec la base", async () => {
    vi.mocked(api.decideItem).mockResolvedValue({
      ok: true,
      data: stateWith([decided("accepted")]),
    });
    const { w } = await mountDetail([point()]);
    await w.find("[data-action=accepted]").trigger("click");
    await flushPromises();
    expect(api.decideItem).toHaveBeenCalledWith("2026-11-10-point", {
      base: "v1",
      item: "i1",
      decision: "accepted",
    });
    expect(w.find("[data-testid=decision]").text()).toContain("accepté");
  });

  test("Modifier ouvre DoseFields, envoie decision modified + final", async () => {
    const final = { sets: 2, hold: 35, rest: 60 };
    vi.mocked(api.decideItem).mockResolvedValue({
      ok: true,
      data: stateWith([decided("modified", final)]),
    });
    const { w } = await mountDetail([point()]);
    expect(w.find("fieldset").exists()).toBe(false);
    await w.find("[data-action=modify]").trigger("click");
    expect(w.find("fieldset").exists()).toBe(true);
    await w.find("[data-field=hold]").setValue("35");
    await w.find("[data-action=save-modified]").trigger("click");
    await flushPromises();
    expect(api.decideItem).toHaveBeenCalledWith("2026-11-10-point", {
      base: "v1",
      item: "i1",
      decision: "modified",
      final,
    });
  });

  test("Modifier : dose finale égale à la dose actuelle → refusée, rien envoyé", async () => {
    const { w } = await mountDetail([point()]);
    await w.find("[data-action=modify]").trigger("click");
    await w.find("[data-field=hold]").setValue("30");
    await w.find("[data-action=save-modified]").trigger("click");
    await flushPromises();
    expect(api.decideItem).not.toHaveBeenCalled();
    expect(w.find("[data-testid=same-dose]").text()).toContain("identique");
  });

  test("erreur d'item : lignes d'erreur affichées, vue active (Appliquer, Clore)", async () => {
    const n = decided("accepted");
    n.errors = [`${POINT} : item i1 : étape renfo-demo/planche en pause — seule action permise`];
    const { w } = await mountDetail([n]);
    expect(w.find("[data-testid=item-errors]").text()).toContain("item i1 : étape");
    expect(w.find("[data-action=apply]").exists()).toBe(true);
    expect(w.find("[data-action=close]").exists()).toBe(true);
  });

  test("erreur de note (programme introuvable) : lecture seule", async () => {
    const n = decided("accepted");
    n.errors = n.blocking = [`${POINT} : programme « demo » introuvable`];
    const { w } = await mountDetail([n]);
    expect(w.text()).toContain("lecture seule");
    expect(w.find("[data-action=apply]").exists()).toBe(false);
  });

  test("Appliquer envoie les deux bases et affiche les résultats", async () => {
    const after = decided("accepted");
    after.proposition = { ...after.proposition!, status: "done" } as PropositionNote["proposition"];
    if (after.proposition?.kind === "point") after.proposition.items[0]!.outcome = "applied";
    vi.mocked(api.applyProposition).mockResolvedValue({
      ok: true,
      data: { state: stateWith([after]), outcomes: [], week: 3, monday: "2026-11-16" },
    });
    const { w } = await mountDetail([decided("accepted")]);
    await w.find("[data-action=apply]").trigger("click");
    await flushPromises();
    expect(api.applyProposition).toHaveBeenCalledWith("2026-11-10-point", {
      base: "v1",
      programmeBase: "p1",
    });
    expect(w.find("[data-testid=outcome]").text()).toContain("appliqué");
    expect(w.find("[data-testid=applied]").text()).toContain("semaine 3");
  });

  test("programme fini : raison affichée, seul Clore reste", async () => {
    vi.mocked(studioClock.today).mockReturnValue("2026-12-14");
    vi.mocked(api.closeProposition).mockResolvedValue({
      ok: true,
      data: stateWith([decided("accepted")]),
    });
    const { w } = await mountDetail([decided("accepted")]);
    expect(w.find("[data-testid=target-reason]").text()).toContain("programme fini");
    expect(w.find("[data-action=apply]").exists()).toBe(false);
    await w.find("[data-action=close]").trigger("click");
    expect(api.closeProposition).toHaveBeenCalledWith("2026-11-10-point", { base: "v1" });
  });

  test("409 → bandeau note modifiée", async () => {
    vi.mocked(api.decideItem).mockResolvedValue({
      ok: false,
      status: 409,
      error: "note modifiée ailleurs, recharger",
    });
    const { w } = await mountDetail([point()]);
    await w.find("[data-action=accepted]").trigger("click");
    await flushPromises();
    expect(w.find("[data-testid=modified-banner]").exists()).toBe(true);
  });

  test("note done → aucun bouton de décision", async () => {
    const done = decided("accepted");
    done.proposition = { ...done.proposition!, status: "done" } as PropositionNote["proposition"];
    const { w } = await mountDetail([done]);
    expect(w.findAll("[data-testid=point-item] button")).toHaveLength(0);
    expect(w.find("[data-action=apply]").exists()).toBe(false);
    expect(w.find("[data-action=close]").exists()).toBe(false);
  });

  test("séance : aperçu avec sources, « Ouvrir dans l'éditeur » sans rien écrire", async () => {
    const { w, router } = await mountDetail([seanceNote()]);
    expect(w.text()).toContain("Source globale");
    expect(w.find("[data-testid=step-source]").text()).toBe("Source de l'étape");
    await w.find("[data-action=open-editor]").trigger("click");
    await flushPromises();
    expect(api.seanceFromProposition).not.toHaveBeenCalled();
    expect(router.currentRoute.value.name).toBe("studio-proposition-seance");
    expect(router.currentRoute.value.params.slug).toBe("2026-11-10-mobilite");
  });

  test("séance : variante légère → base nommée", async () => {
    const n = seanceNote();
    n.proposition = {
      ...n.proposition!,
      variantOf: "renfo-demo",
    } as PropositionNote["proposition"];
    const { w } = await mountDetail([n]);
    expect(w.find("[data-testid=variant-of]").text()).toBe("Variante légère de Renfo démo");
    const { w: plain } = await mountDetail([seanceNote()]);
    expect(plain.find("[data-testid=variant-of]").exists()).toBe(false);
  });

  test("séance : Refuser appelle close", async () => {
    vi.mocked(api.closeProposition).mockResolvedValue({
      ok: true,
      data: stateWith([seanceNote()]),
    });
    const { w } = await mountDetail([seanceNote()]);
    await w.find("[data-action=refuse]").trigger("click");
    expect(api.closeProposition).toHaveBeenCalledWith("2026-11-10-mobilite", { base: "v1" });
  });

  describe("conseil", () => {
    const rows = (w: Awaited<ReturnType<typeof mountDetail>>["w"]) =>
      w.findAll("[data-testid=conseil-item]");

    test("une ligne par item : ancre, texte, cible à désactiver, raison", async () => {
      const { w } = await mountDetail([conseilNote()]);
      const [r1, r2] = rows(w);
      expect(r1!.text()).toContain("Planche");
      expect(r1!.text()).toContain("Souffler en montant");
      expect(r1!.text()).toContain("Première semaine");
      expect(r1!.findAll("button").map((b) => b.text())).toEqual([
        "Accepter",
        "Modifier",
        "Refuser",
      ]);
      expect(r2!.text()).toContain("désactiver");
      expect(r2!.text()).toContain("vieux");
      expect(r2!.findAll("button").map((b) => b.text())).toEqual(["Accepter", "Refuser"]);
    });

    test("Accepter envoie la décision avec la base", async () => {
      vi.mocked(api.decideItem).mockResolvedValue({ ok: true, data: stateWith([conseilNote()]) });
      const { w } = await mountDetail([conseilNote()]);
      await rows(w)[0]!.find("[data-action=accepted]").trigger("click");
      await flushPromises();
      expect(api.decideItem).toHaveBeenCalledWith("2026-11-10-conseils", {
        base: "v1",
        item: "c1",
        decision: "accepted",
      });
    });

    test("Modifier : champ texte, envoie modified + final", async () => {
      vi.mocked(api.decideItem).mockResolvedValue({ ok: true, data: stateWith([conseilNote()]) });
      const { w } = await mountDetail([conseilNote()]);
      await rows(w)[0]!.find("[data-action=modify]").trigger("click");
      await w.find("[data-field=final]").setValue("Expirer en montant");
      await w.find("[data-action=save-modified]").trigger("click");
      await flushPromises();
      expect(api.decideItem).toHaveBeenCalledWith("2026-11-10-conseils", {
        base: "v1",
        item: "c1",
        decision: "modified",
        final: "Expirer en montant",
      });
    });

    test("Appliquer désactivé tant que tout n'est pas décidé ; envoie bases des cibles", async () => {
      const done = conseilNote([{ decision: "refused" }, { decision: "accepted" }]);
      const { w: w0 } = await mountDetail([conseilNote()]);
      expect(w0.find("[data-action=apply]").attributes("disabled")).toBeDefined();
      vi.mocked(api.applyProposition).mockResolvedValue({
        ok: true,
        data: { state: stateWith([done]), outcomes: [], week: 0, monday: "" },
      });
      const { w, store } = await mountDetail([done]);
      store.state!.versions[VIEUX] = "n1";
      expect(w.find("[data-action=apply]").attributes("disabled")).toBeUndefined();
      await w.find("[data-action=apply]").trigger("click");
      await flushPromises();
      expect(api.applyProposition).toHaveBeenCalledWith("2026-11-10-conseils", {
        base: "v1",
        bases: { [VIEUX]: "n1" },
      });
    });

    test("erreur sans marqueur d'item : affichée dans le bandeau, pas perdue", async () => {
      const { w } = await mountDetail([
        conseilNote(
          [],
          [`${CONSEIL} : item c2 : cible introuvable`, `${CONSEIL} : erreur globale`],
        ),
      ]);
      const box = w.find("[data-testid=item-errors]");
      expect(box.text()).toContain("erreur globale");
      expect(box.text()).not.toContain("cible introuvable");
    });

    test("erreur d'item affichée sur la ligne", async () => {
      const { w } = await mountDetail([
        conseilNote([], [`${CONSEIL} : item c2 : conseil « vieux » introuvable`]),
      ]);
      const [r1, r2] = rows(w);
      expect(r1!.find("[data-testid=item-error]").exists()).toBe(false);
      expect(r2!.find("[data-testid=item-error]").text()).toContain(
        "conseil « vieux » introuvable",
      );
    });
  });
});

test("mise en page commune : fil vers Propositions, titre = résumé, actions du point conservées", async () => {
  const { w } = await mountDetail([point()]);
  const crumb = w.get('nav[aria-label="Fil d\'Ariane"] a');
  expect(crumb.attributes("href")).toBe("/studio/propositions");
  expect(crumb.text()).toBe("Propositions");
  expect(w.get("main header h1").text()).toBe("Point de la semaine 2");
  expect(w.find("[data-action=apply]").exists()).toBe(true);
});

describe("PropositionDetail : programme", () => {
  const PROG = "data/propositions/2026-11-10-hiver.md";
  const programmeNote = (blocking: string[] = []): PropositionNote => ({
    path: PROG,
    slug: "2026-11-10-hiver",
    text: "",
    body: "",
    errors: blocking,
    blocking,
    proposition: {
      kind: "programme",
      date: "2026-11-10",
      status: "open",
      summary: "Programme d'hiver",
      programme: "hiver",
      complet: {
        name: "Hiver",
        start: "2026-11-16",
        weeks: 3,
        goal: "Souplesse",
        rules: [],
        blocks: [{ weeks: 3, days: {}, changes: [] }],
      },
      seances: [],
      repartition: [{ objectif: "souplesse-hanches", ou: ["mobilite-a"] }],
      sources: [],
    } as PropositionNote["proposition"],
  });

  test("résumé et lien « Relire dans l'éditeur »", async () => {
    const { w } = await mountDetail([programmeNote()]);
    expect(w.text()).toContain("Programme proposé · 10 novembre · 3 semaines");
    const link = w.findAll("a").find((a) => a.text() === "Relire dans l'éditeur")!;
    expect(link.attributes("href")).toBe("/studio/propositions/2026-11-10-hiver/programme");
  });

  test("erreurs croisées : listées, le lien reste (l'éditeur permet de corriger)", async () => {
    const { w } = await mountDetail([
      programmeNote([`${PROG} : début passé (2026-11-02) : choisir un lundi à venir`]),
    ]);
    expect(w.text()).toContain("début passé (2026-11-02) : choisir un lundi à venir");
    const link = w.findAll("a").find((a) => a.text() === "Relire dans l'éditeur")!;
    expect(link.attributes("href")).toBe("/studio/propositions/2026-11-10-hiver/programme");
  });
});
