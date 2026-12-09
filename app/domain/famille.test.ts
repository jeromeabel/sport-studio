import { describe, expect, test } from "vitest";
import { FAMILLES, FAMILLE_LABEL, familleOf } from "./famille.ts";
import { EXERCISE_TYPES, ExerciseFrontmatter, SEANCE_TYPES } from "./schema.ts";

describe("familles d'activité", () => {
  test("quatre familles, celles des repères de santé publique", () => {
    expect(FAMILLES).toEqual(["endurance", "renforcement", "souplesse", "equilibre"]);
  });

  test("chaque type d'exercice a une famille", () => {
    for (const t of EXERCISE_TYPES) expect(FAMILLES).toContain(familleOf(t));
  });

  test("mobilité et souplesse passive : une seule famille, la souplesse", () => {
    expect(familleOf("mobilite")).toBe("souplesse");
    expect(familleOf("souplesse")).toBe("souplesse");
  });

  test("cardio → endurance, renfo → renforcement, équilibre → équilibre", () => {
    expect(familleOf("cardio")).toBe("endurance");
    expect(familleOf("renfo")).toBe("renforcement");
    expect(familleOf("equilibre")).toBe("equilibre");
  });

  test("chaque famille est couverte par un type et a un libellé", () => {
    for (const f of FAMILLES) {
      expect(EXERCISE_TYPES.some((t) => familleOf(t) === f)).toBe(true);
      expect(FAMILLE_LABEL[f]).toBeTruthy();
    }
  });
});

describe("types d'exercice", () => {
  const exo = { name: "Exo", type: "renfo", zones: ["bras"], private: false };

  test("bureau (contexte) et kine (provenance) ne sont pas des types d'exercice", () => {
    expect(ExerciseFrontmatter.safeParse(exo).success).toBe(true);
    expect(ExerciseFrontmatter.safeParse({ ...exo, type: "bureau" }).success).toBe(false);
    expect(ExerciseFrontmatter.safeParse({ ...exo, type: "kine" }).success).toBe(false);
  });

  test("kine n'est pas non plus un type de séance", () => {
    expect((SEANCE_TYPES as readonly string[]).includes("kine")).toBe(false);
  });

  test("bureau reste un type de séance", () => {
    expect(SEANCE_TYPES).toContain("bureau");
  });
});
