// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import type { PlanStep } from "../../domain/player";
import StepCard from "./StepCard.vue";

const item: PlanStep = {
  step: { id: "pompes", label: "Pompes", dose: { sets: 3, reps: 10 } },
  phase: "Corps",
  dose: { sets: 3, reps: 10 },
  adjusted: false,
  caution: false,
  segments: [],
};

test("Ajuster : à droite de la rangée, min-h-12, pas size xl, même aria-label", () => {
  const w = mount(StepCard, { props: { item, adjustable: true } });
  const b = w.get("[data-testid=adjust]");
  expect(b.attributes("aria-label")).toBe("Ajuster : Pompes");
  expect(b.classes()).toContain("min-h-12");
  expect(b.classes()).not.toContain("h-14");
  expect(b.classes()).toContain("shrink-0");
  // frère direct du bloc de texte, pas dedans : à droite de la rangée
  expect(b.element.parentElement).toBe(w.get("[data-testid=step]").element);
  expect(w.get("[data-testid=step]").classes()).toContain("items-start");
});

test("reserveImage sans posture : un carré de 64 px avec l'icône du type, sans texte", () => {
  const w = mount(StepCard, { props: { item, reserveImage: true } });
  const slot = w.get("[data-testid=posture-slot]");
  expect(slot.classes()).toContain("size-16");
  expect(slot.text()).toBe("");
  // Lot 14d : plus de retrait vide, un carré `surface-2` avec une icône décorative.
  expect(slot.classes()).toContain("bg-surface-2");
  expect(slot.find("svg").exists()).toBe(true);
  expect(slot.attributes("aria-hidden")).toBe("true");
});

test("sans reserveImage et sans posture : pas d'emplacement", () => {
  const w = mount(StepCard, { props: { item } });
  expect(w.find("[data-testid=posture-slot]").exists()).toBe(false);
});

test("étape qui vise un test : nom du test, « Test » à la place de la dose, lien vers sa fiche", () => {
  const test1: PlanStep = {
    step: { id: "test-1", repere: "planche", label: "" },
    phase: "Force",
    repere: { slug: "planche", kind: "nombre", label: "Planche", paliers: [10] } as never,
    adjusted: false,
    caution: false,
    segments: [],
  };
  const w = mount(StepCard, {
    props: { item: test1, adjustable: true },
    global: { stubs: { RouterLink: { template: "<a data-testid='step-test'><slot /></a>" } } },
  });
  const link = w.get("[data-testid=step-test]");
  expect(link.text()).toContain("Planche");
  // Toute la colonne du nom est le lien, d'au moins 48 px.
  expect(link.text()).toContain("Test");
  expect(link.classes()).toContain("min-h-12");
  expect(w.find("[data-testid=adjust]").exists()).toBe(false);
});

test("vignette : taille gardée, centrée à la verticale quand la carte est plus haute", () => {
  const w = mount(StepCard, { props: { item, reserveImage: true } });
  const thumb = w.get("[data-testid=step-thumb]");
  expect(thumb.classes()).toContain("self-center");
  expect(thumb.classes()).toContain("shrink-0");
  expect(thumb.get("[data-testid=posture-slot]").classes()).toContain("size-16");
});
