// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useDesk } from "./desk";
import { useProgrammeDrafts } from "./programme-drafts";
import { useStudioStore } from "./store";
import { createMemoryHistory, createRouter } from "vue-router";
import { studioRoutes } from "./routes";

const slug = vi.hoisted(() => ({ value: null as string | null }));
vi.mock("./programme", async (orig) => ({
  ...(await orig<typeof import("./programme")>()),
  currentProgrammeSlug: () => slug.value,
}));
vi.mock("./api", () => ({ getState: vi.fn() }));

const router = createRouter({ history: createMemoryHistory(), routes: studioRoutes });

describe("studioRoutes", () => {
  test("le calendrier prend toute la page", () => {
    const r = router.resolve("/studio/calendrier?mois=2026-12");
    expect(r.name).toBe("studio-calendar");
    expect(r.meta.wide).toBe(true);
  });

  test("les exercices vivent sous /studio/exercices", () => {
    expect(router.resolve("/studio/exercices/_nouveau").name).toBe("studio-exercise-new");
    expect(router.resolve("/studio/exercices/planche").name).toBe("studio-exercise");
    expect(router.resolve("/studio/exercices/planche").meta.wide).toBe(true);
    // L'ancien éditeur, avec ses colonnes.
    const old = router.resolve("/studio/exercices/planche/reglages");
    expect(old.name).toBe("studio-exercise-settings");
    expect(old.meta.wide).toBeUndefined();
  });

  test("les tests vivent sous /studio/tests", () => {
    expect(router.resolve("/studio/tests").name).toBe("studio-tests");
    expect(router.resolve("/studio/tests/_nouveau").name).toBe("studio-test-new");
    expect(router.resolve("/studio/tests/pompes").name).toBe("studio-test");
  });

  test("les anciennes adresses /studio/moi mènent au profil", async () => {
    await router.push("/studio/moi");
    expect(router.currentRoute.value.fullPath).toBe("/studio/profil");
    await router.push("/studio/moi/materiel");
    expect(router.currentRoute.value.fullPath).toBe("/studio/profil?volet=materiel");
  });

  test("les anciennes pages de notes mènent à la page qui les remplace", async () => {
    await router.push("/studio/profil");
    expect(router.currentRoute.value.fullPath).toBe("/studio/profil");
    for (const [old, now] of [
      ["contexte", "/studio/profil"],
      ["notes", "/studio/profil"],
      ["pieces", "/studio/profil"],
      ["materiel", "/studio/profil?volet=materiel"],
      ["objectifs", "/studio/objectifs/modifier"],
    ]) {
      await router.push(`/studio/profil/${old}`);
      expect(router.currentRoute.value.fullPath).toBe(now);
    }
  });

  test("/studio ouvre le plan en cours, /studio/seances la liste ; `?s=` choisit", async () => {
    setActivePinia(createPinia());
    useStudioStore().state = {
      studio: {
        seances: [
          { slug: "b", title: "B", phases: [] },
          { slug: "a", title: "A", phases: [] },
        ],
        programmes: [],
      },
    } as never;
    const go = async (path: string) => {
      await router.push(path);
      return router.currentRoute.value.fullPath;
    };
    slug.value = "plan-a";
    expect(await go("/studio")).toBe("/studio/plan/plan-a");
    expect(await go("/studio/seances")).toBe("/studio/seances");
    expect(router.currentRoute.value.meta.wide).toBe(true);
    await go("/studio/profil");
    expect(await go("/studio/seances?s=b")).toBe("/studio/seances/b");
    expect(router.currentRoute.value.meta.wide).toBe(true);
    // L'ancien écran, avec ses colonnes.
    await go("/studio/seances/b/reglages");
    expect(router.currentRoute.value.name).toBe("studio-seance-settings");
    expect(router.currentRoute.value.meta.wide).toBeUndefined();
    // Plus d'accueil à part.
    expect(await go("/studio/ancien")).toBe("/studio/plan/plan-a");
    expect(await go("/studio/exercices")).toBe("/studio/exercices");
    expect(router.currentRoute.value.meta.wide).toBe(true);
  });

  test("`_nouvelle` ouvre « Partir de quoi ? » ; `?depuis=` part d'une copie", async () => {
    setActivePinia(createPinia());
    useStudioStore().state = {
      studio: { seances: [{ slug: "a", title: "A", phases: [] }], programmes: [] },
    } as never;
    await router.push("/studio/seances/_nouvelle?depuis=a");
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances");
    expect(useDesk().creating).toEqual({ from: "a" });
  });

  test("« Préparer la suite » d'un plan : `_nouveau?suite=` part de lui", async () => {
    setActivePinia(createPinia());
    useStudioStore().state = { studio: { seances: [], programmes: [] } } as never;
    await router.push("/studio/programmes/_nouveau?suite=plan-a");
    expect(useProgrammeDrafts().creating).toEqual({ from: "plan-a" });
  });

  test("sans aucun programme, /studio ouvre leur liste", async () => {
    slug.value = null;
    setActivePinia(createPinia());
    useStudioStore().state = { studio: { seances: [], programmes: [] } } as never;
    await router.push("/studio");
    expect(router.currentRoute.value.name).toBe("studio-programmes");
  });

  test("exercices/nouveau ouvre l'exercice de slug « nouveau »", () => {
    const r = router.resolve("/studio/exercices/nouveau");
    expect(r.name).toBe("studio-exercise");
    expect(r.params.slug).toBe("nouveau");
  });

  test("un ancien lien /studio/catalogue mène au même exercice", async () => {
    await router.push("/studio/catalogue/planche");
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices/planche");
    await router.push("/studio/catalogue/_nouveau");
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices/_nouveau");
  });

  test.each(["seance", "programme"])("ancienne relecture d'une proposition (%s)", async (kind) => {
    await router.push(`/studio/propositions/2026-12-02-gainage/${kind}`);
    expect(router.currentRoute.value.fullPath).toBe("/studio/propositions/2026-12-02-gainage");
    expect(router.currentRoute.value.name).toBe("studio-proposition");
  });

  test("détour séance → exercice : fiche de l'exercice avec `from` (titre et phase en requête)", () => {
    const props = (path: string) => {
      const r = router.resolve(path);
      const fn = r.matched.at(-1)!.props.default as (route: typeof r) => Record<string, unknown>;
      return { name: r.name, props: fn(r) };
    };
    expect(
      props("/studio/seances/renfo-base/exercice/quadrupedie?titre=Renfo%20de%20base&phase=Corps"),
    ).toEqual({
      name: "studio-seance-exercise",
      props: {
        slug: "quadrupedie",
        from: { kind: "seance", slug: "renfo-base", title: "Renfo de base", phase: "Corps" },
      },
    });
    expect(props("/studio/propositions/2026-12-02-gainage/exercice/planche")).toEqual({
      name: "studio-proposition-exercise",
      props: {
        slug: "planche",
        from: {
          kind: "proposition",
          slug: "2026-12-02-gainage",
          title: "2026-12-02-gainage",
          phase: "",
        },
      },
    });
  });

  test("/studio/propositions ouvre l'idée la plus récente", async () => {
    setActivePinia(createPinia());
    const idea = (slug: string, date: string) => ({
      slug,
      proposition: { kind: "seance", date, status: "open" },
    });
    useStudioStore().state = {
      studio: { seances: [], programmes: [] },
      propositions: [idea("a", "2026-12-02"), idea("b", "2026-12-09")],
    } as never;
    await router.push("/studio/propositions");
    expect(router.currentRoute.value.fullPath).toBe("/studio/propositions/b");
  });

  describe("/studio/plan", () => {
    beforeEach(() => {
      setActivePinia(createPinia());
      useStudioStore().state = { studio: { programmes: [] } } as never;
    });

    test("mène au plan en cours, sans colonnes", async () => {
      slug.value = "hiver";
      await router.push("/studio/plan");
      expect(router.currentRoute.value.fullPath).toBe("/studio/plan/hiver");
      expect(router.currentRoute.value.meta.wide).toBe(true);
    });

    test("sans plan : l'ancienne liste", async () => {
      slug.value = null;
      await router.push("/studio/plan");
      expect(router.currentRoute.value.fullPath).toBe("/studio/programmes");
    });
  });

  describe("/studio/programme", () => {
    beforeEach(() => {
      setActivePinia(createPinia());
      useStudioStore().state = { studio: { programmes: [] } } as never;
    });

    test("mène au programme en cours", async () => {
      slug.value = "hiver";
      await router.push("/studio/programme");
      expect(router.currentRoute.value.fullPath).toBe("/studio/programmes/hiver");
    });

    test("sans programme : la liste", async () => {
      slug.value = null;
      await router.push("/studio/programme");
      expect(router.currentRoute.value.fullPath).toBe("/studio/programmes");
    });
  });
});
