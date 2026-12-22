// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useDesk } from "./desk";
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
  test("les exercices vivent sous /studio/exercices", () => {
    expect(router.resolve("/studio/exercices").name).toBe("studio-exercises");
    expect(router.resolve("/studio/exercices/_nouveau").name).toBe("studio-exercise-new");
    expect(router.resolve("/studio/exercices/planche").name).toBe("studio-exercise");
  });

  test("les tests vivent sous /studio/tests", () => {
    expect(router.resolve("/studio/tests").name).toBe("studio-tests");
    expect(router.resolve("/studio/tests/_nouveau").name).toBe("studio-test-new");
    expect(router.resolve("/studio/tests/pompes").name).toBe("studio-test");
  });

  test("Moi s'ouvre sur le matériel ; une note inconnue aussi", async () => {
    await router.push("/studio/moi");
    expect(router.currentRoute.value.fullPath).toBe("/studio/moi/materiel");
    await router.push("/studio/moi/contexte");
    expect(router.currentRoute.value.params.note).toBe("contexte");
    await router.push("/studio/moi/pieces");
    expect(router.currentRoute.value.fullPath).toBe("/studio/moi/materiel");
  });

  test("la fiche d'un exercice s'ouvre sous la liste, qui reste montée", () => {
    const r = router.resolve("/studio/exercices/planche");
    expect(r.matched.map((m) => m.name)).toEqual([
      undefined,
      "studio-exercises",
      "studio-exercise",
    ]);
    expect(r.meta.layoutKey).toBe("exercices");
    expect(router.resolve("/studio/exercices/_nouveau").meta.layoutKey).toBe("exercices");
  });

  test("/studio et /studio/seances ouvrent une séance ; `?s=` la choisit", async () => {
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
    expect(await go("/studio")).toMatch(/^\/studio\/seances\/[ab]$/);
    expect(await go("/studio/seances?s=b")).toBe("/studio/seances/b");
    expect(await go("/studio/ancien")).toBe("/studio/ancien");
  });

  test("`_nouvelle` ouvre « Partir de quoi ? » ; `?depuis=` part d'une copie", async () => {
    setActivePinia(createPinia());
    useStudioStore().state = {
      studio: { seances: [{ slug: "a", title: "A", phases: [] }], programmes: [] },
    } as never;
    await router.push("/studio/seances/_nouvelle?depuis=a");
    expect(router.currentRoute.value.fullPath).toBe("/studio/seances/a");
    expect(useDesk().creating).toEqual({ from: "a" });
  });

  test("sans aucune séance, le bureau vide s'affiche", async () => {
    setActivePinia(createPinia());
    useStudioStore().state = { studio: { seances: [], programmes: [] } } as never;
    await router.push("/studio");
    expect(router.currentRoute.value.name).toBe("studio");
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
    await router.push("/studio/catalogue");
    expect(router.currentRoute.value.fullPath).toBe("/studio/exercices");
  });

  test("une proposition de séance se relit dans l'éditeur de séance", async () => {
    const r = router.resolve("/studio/propositions/2026-12-02-gainage/seance");
    expect(r.name).toBe("studio-proposition-seance");
    const record = r.matched.at(-1)!;
    const props = record.props.default as (route: typeof r) => Record<string, unknown>;
    expect(props(r)).toEqual({ slug: null, proposition: "2026-12-02-gainage" });
    expect(router.resolve("/studio/propositions/2026-12-02-gainage").name).toBe(
      "studio-proposition",
    );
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
