// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { Exercise } from "../../../domain/schema";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import ExerciseList from "./ExerciseList.vue";

const exo = (slug: string): Exercise => ({
  slug,
  name: slug.toUpperCase(),
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [{ image: `${slug}.png`, label: slug }],
  private: false,
  cues: [],
  notes: "",
});

function mountList(exercises: Exercise[], errors: string[]) {
  setActivePinia(createPinia());
  useStudioStore().state = {
    studio: { exercises, seances: [], programmes: [], conseils: [] },
    errors,
    warnings: [],
    invalid: [],
    versions: {},
    comments: {},
    propositions: [],
    journal: [],
    bundle: null,
    root: "/racine",
  } as StudioState;
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/:p(.*)", component: { template: "<div />" } }],
  });
  const w = mount(ExerciseList, { global: { plugins: [router] } });
  return w.findAll("[data-testid=exercises] li").map((r) => r.text());
}

describe("ExerciseList : badge d'erreur", () => {
  test("erreur de catalogue/abc.md : ne compte pas pour catalogue/ab.md", () => {
    const rows = mountList([exo("ab"), exo("abc")], ["catalogue/abc.md : name : texte attendu"]);
    expect(rows[0]).toContain("AB");
    expect(rows[0]).not.toContain("erreur");
    expect(rows[1]).toContain("1 erreur(s)");
  });

  test("data/catalogue/ab.md ne compte pas pour catalogue/ab.md", () => {
    const rows = mountList([exo("ab")], ["data/catalogue/ab.md : name : texte attendu"]);
    expect(rows[0]).not.toContain("erreur");
  });

  test("« en double » / image partagée : compte pour chaque note nommée", () => {
    const rows = mountList(
      [exo("ab"), exo("abc")],
      [
        "exercice « ab » en double : catalogue/ab.md et data/catalogue/ab.md",
        "image « ab.png » revendiquée par deux exercices : catalogue/ab.md et catalogue/abc.md",
      ],
    );
    expect(rows[0]).toContain("2 erreur(s)");
    expect(rows[1]).toContain("1 erreur(s)");
  });
});
