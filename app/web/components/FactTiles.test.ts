// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import FactTiles from "./FactTiles.vue";

const fact = (id: string) => ({ id, label: id, value: "1" }) as never;

test("deux faits : deux colonnes ; trois : trois colonnes ; libellés en titre de section", () => {
  const two = mount(FactTiles, { props: { facts: [fact("Durée"), fact("Exercices")] } });
  expect(two.get("[data-testid=facts]").classes()).toContain("grid-cols-2");
  const three = mount(FactTiles, { props: { facts: [fact("a"), fact("b"), fact("c")] } });
  expect(three.get("[data-testid=facts]").classes()).toContain("grid-cols-3");
  expect(three.get("dt").classes()).toContain("section-label");
});
