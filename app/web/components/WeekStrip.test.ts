// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import WeekStrip, { type StripDay } from "./WeekStrip.vue";

const day = (mark: StripDay["mark"], i: number): StripDay => ({
  key: `d${i}`,
  date: `2026-11-${20 + i}`,
  letter: "L",
  num: 20 + i,
  isToday: false,
  icon: null,
  mark,
});

describe("WeekStrip", () => {
  const w = mount(WeekStrip, {
    props: {
      days: [day("done", 0), day("planned", 1), day("dropped", 2), day("none", 3)],
      selected: "",
    },
  });

  test("jamais « pas fait »", () => {
    expect(w.text()).not.toContain("pas fait");
  });

  test("textes de marque", () => {
    expect(w.findAll(".sr-only").map((e) => e.text())).toEqual([
      "fait",
      "prévu",
      "pas ce jour-là",
      "libre",
    ]);
  });

  test("marque faite pleine", () => {
    expect(w.find('[data-mark="done"]').classes()).toContain("bg-foreground");
    expect(w.find('[data-mark="planned"]').classes()).not.toContain("bg-foreground");
  });
});
