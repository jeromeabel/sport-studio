// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import type { Exercise } from "../../../domain/schema";
import BilanPreview from "./BilanPreview.vue";

const exo = {
  slug: "pompe",
  name: "Pompe",
  private: false,
  postures: [{ image: "pompe.png", label: "bas" }],
} as unknown as Exercise;

const make = (props: Record<string, unknown>) =>
  mount(BilanPreview, {
    props: { question: "Q ?", kind: "palier", exercises: [exo], paliers: [], images: [], ...props },
  });

describe("BilanPreview", () => {
  test("palier sans image : liste de marches en texte", () => {
    const w = make({ paliers: ["a", "b", "c"], images: [null, null, null] });
    expect(w.attributes("data-mode")).toBe("list");
    expect(w.findAll("li")).toHaveLength(3);
    expect(w.find("img").exists()).toBe(false);
  });

  test("palier avec images : vignettes (échelle), marches vides ignorées", () => {
    const w = make({ paliers: ["a", "b", "c", ""], images: ["pompe.png", null, null, null] });
    expect(w.attributes("data-mode")).toBe("ladder");
    expect(w.findAll("li")).toHaveLength(3);
    expect(w.findAll("img")).toHaveLength(1);
  });

  test("nombre : une mesure à saisir avec l'unité", () => {
    const w = make({ kind: "nombre", unit: "répétitions", paliers: ["5"], images: [null] });
    expect(w.find("[data-testid=preview-number]").text()).toContain("répétitions");
  });
});
