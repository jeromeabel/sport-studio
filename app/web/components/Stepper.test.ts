// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import Stepper from "./Stepper.vue";

test("−/+ et valeur : même hauteur de 48 px, centrés sur la même ligne", () => {
  const w = mount(Stepper, {
    props: { modelValue: 10, label: "Durée", unit: "min", step: 5 },
  });
  const out = w.get("output");
  expect(out.classes()).toEqual(
    expect.arrayContaining(["h-12", "inline-flex", "items-center", "justify-center"]),
  );
  const buttons = w.findAll("button");
  expect(buttons).toHaveLength(2);
  for (const b of buttons) expect(b.classes()).toContain("size-12");
  expect(w.get("[data-testid=stepper-controls]").classes()).toContain("items-center");
});

test("noms accessibles inchangés", () => {
  const w = mount(Stepper, { props: { modelValue: 3, label: "Séries" } });
  expect(w.find("button[aria-label='Diminuer : Séries']").exists()).toBe(true);
  expect(w.find("button[aria-label='Augmenter : Séries']").exists()).toBe(true);
  expect(w.get("output").attributes("aria-label")).toBe("Séries : 3");
});
