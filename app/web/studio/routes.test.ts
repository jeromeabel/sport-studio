import { describe, expect, test } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import { studioRoutes } from "./routes";

const router = createRouter({ history: createMemoryHistory(), routes: studioRoutes });

describe("studioRoutes", () => {
  test("création d'exercice sur catalogue/_nouveau", () => {
    expect(router.resolve("/studio/catalogue/_nouveau").name).toBe("studio-exercise-new");
  });

  test("catalogue/nouveau ouvre l'exercice de slug « nouveau »", () => {
    const r = router.resolve("/studio/catalogue/nouveau");
    expect(r.name).toBe("studio-exercise");
    expect(r.params.slug).toBe("nouveau");
  });
});
