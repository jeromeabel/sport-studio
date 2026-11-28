// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import type { Exercise } from "../../../domain/schema";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import CatalogueList from "./CatalogueList.vue";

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

describe("CatalogueList", () => {
  test("badge d'erreur : seules les erreurs préfixées par le chemin de la note comptent", async () => {
    setActivePinia(createPinia());
    useStudioStore().state = {
      studio: { exercises: [exo("ab"), exo("abc")], seances: [], programmes: [], conseils: [] },
      errors: ["catalogue/abc.md : notes : voir catalogue/ab.md"],
      warnings: [],
      invalid: [],
      versions: {},
      comments: {},
      propositions: [],
      journal: [],
      root: "/racine",
    } as StudioState;
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/:p(.*)", component: { template: "<div />" } }],
    });
    const w = mount(CatalogueList, { global: { plugins: [router] } });
    const rows = w.findAll("[data-testid=exercises] li");
    expect(rows[0]!.text()).toContain("AB");
    expect(rows[0]!.text()).not.toContain("erreur");
    expect(rows[1]!.text()).toContain("1 erreur(s)");
  });
});
