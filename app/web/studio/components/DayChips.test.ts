// @vitest-environment jsdom
import { expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import DayChips from "./DayChips.vue";

test("jour choisi marqué par inversion, jamais en bouton plein", () => {
  const w = mount(DayChips, { props: { modelValue: ["lun"] } });
  const lun = w.get("[data-day=lun]");
  expect(lun.attributes("aria-pressed")).toBe("true");
  expect(lun.classes()).toContain("aria-pressed:bg-select");
  expect(lun.classes().join(" ")).not.toContain("bg-primary");
});
