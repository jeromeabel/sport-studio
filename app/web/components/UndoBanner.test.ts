// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import UndoBanner from "./UndoBanner.vue";

test("role status, texte entier, Annuler émet undo", async () => {
  const w = mount(UndoBanner, { props: { text: "Passé : un titre d'exercice assez long" } });
  expect(w.get("[role=status]").text()).toContain("Passé : un titre d'exercice assez long");
  expect(w.html()).not.toContain("truncate");
  const b = w.get("[data-testid=undo]");
  expect(b.text()).toBe("Annuler");
  expect(b.classes()).toContain("min-h-12");
  await b.trigger("click");
  expect(w.emitted("undo")).toHaveLength(1);
});
