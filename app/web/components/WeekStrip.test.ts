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
      selected: "2026-11-20",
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

  test("jour choisi, aujourd'hui non choisi, autre : bordures et aria-current", () => {
    const days = [day("done", 0), { ...day("planned", 1), isToday: true }, day("none", 2)];
    const v = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    const [chosen, today, other] = v.findAll("button");
    expect(chosen!.classes()).toEqual(expect.arrayContaining(["border-2", "border-foreground"]));
    expect(chosen!.attributes("aria-current")).toBe("page");
    expect(today!.classes()).toEqual(
      expect.arrayContaining(["border", "border-border-strong", "font-semibold"]),
    );
    expect(today!.attributes("aria-current")).toBe("date");
    expect(other!.classes()).toContain("border-border");
    expect(other!.classes()).not.toContain("font-semibold");
    expect(other!.attributes("aria-current")).toBeUndefined();
  });

  test("aujourd'hui reste en gras quand il est le jour choisi", () => {
    const days = [{ ...day("done", 0), isToday: true }, day("none", 1)];
    const v = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    const [chosen, other] = v.findAll("button");
    expect(chosen!.classes()).toContain("font-semibold");
    expect(other!.classes()).not.toContain("font-semibold");
  });
});
