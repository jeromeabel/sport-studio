import { beforeEach, describe, expect, test, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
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

  test("séances : `?s=` choisit le détail, la liste reste montée ; `?depuis=` duplique", () => {
    const propsOf = (path: string) => {
      const r = router.resolve(path);
      const fn = r.matched.at(-1)!.props.default as (route: typeof r) => Record<string, unknown>;
      return { name: r.name, layoutKey: r.meta.layoutKey, props: fn(r) };
    };
    expect(propsOf("/studio/seances?s=renfo-demo")).toEqual({
      name: "studio-seances",
      layoutKey: "seances",
      props: { selected: "renfo-demo" },
    });
    expect(propsOf("/studio/seances").props).toEqual({ selected: null });
    expect(propsOf("/studio/seances/_nouvelle?depuis=renfo-demo").props).toEqual({
      slug: null,
      from: "renfo-demo",
    });
    expect(propsOf("/studio/seances/_nouvelle").props).toEqual({ slug: null });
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
