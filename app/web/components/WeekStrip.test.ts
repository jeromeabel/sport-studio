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
      // Lot 14a : le jour choisi est une tuile inversée ; on choisit le jour libre pour lire les
      // marques dans leurs encres ordinaires.
      selected: "2026-11-23",
    },
  });

  test("jamais « pas fait »", () => {
    expect(w.text()).not.toContain("pas fait");
  });

  test("textes de marque", () => {
    expect(w.findAll("[data-testid^=day-] .sr-only").map((e) => e.text())).toEqual([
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

  // Lot 14a : plus de bordures. Jour choisi = tuile inversée, aujourd'hui = point orange.
  test("jour choisi, aujourd'hui non choisi, autre : tuile inversée, point et aria-current", () => {
    const days = [day("done", 0), { ...day("planned", 1), isToday: true }, day("none", 2)];
    const v = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    const [chosen, today, other] = v.findAll("button");
    expect(chosen!.classes()).toEqual(
      expect.arrayContaining(["bg-select", "text-select-foreground"]),
    );
    expect(chosen!.attributes("aria-current")).toBe("page");
    expect(chosen!.find('[data-testid="today-dot"]').exists()).toBe(false);
    // Sur la tuile inversée, la marque échange ses encres.
    expect(chosen!.find('[data-mark="done"]').classes()).toContain("bg-select-foreground");
    expect(today!.classes()).toEqual(expect.arrayContaining(["bg-surface", "font-semibold"]));
    expect(today!.find('[data-testid="today-dot"]').classes()).toContain("bg-(--plate-action)");
    expect(today!.attributes("aria-current")).toBe("date");
    expect(other!.classes()).toContain("bg-surface");
    expect(other!.classes()).not.toContain("font-semibold");
    expect(other!.find('[data-testid="today-dot"]').exists()).toBe(false);
    expect(other!.attributes("aria-current")).toBeUndefined();
  });

  test("numéro sur deux chiffres, jour en trois lettres, tuile ≥ 48 px de haut", () => {
    const v = mount(WeekStrip, {
      props: { days: [{ ...day("none", 0), key: "lun", num: 1 }], selected: "" },
    });
    const b = v.find('[data-testid="day-lun"]');
    expect(b.text()).toContain("01");
    expect(b.text()).toContain("lun");
    // Lot 14d : semaine sans aucune marque = tuile basse (56 px, toujours ≥ 48 px), sans marque.
    expect(b.classes()).toContain("min-h-14");
    expect(b.find("[data-mark]").exists()).toBe(false);
  });

  test("une marque dans la semaine : tuiles hautes, une marque par jour", () => {
    const v = mount(WeekStrip, { props: { days: [day("done", 0), day("none", 1)], selected: "" } });
    const tiles = v.findAll("button[data-testid^=day-]");
    for (const t of tiles) expect(t.classes()).toContain("min-h-20");
    expect(v.findAll("[data-mark]")).toHaveLength(2);
  });

  test("aujourd'hui : jour en gras sans couleur, même point orange, choisi ou non", () => {
    const days = [{ ...day("done", 0), isToday: true }, day("none", 1)];
    const v = mount(WeekStrip, { props: { days, selected: "" } });
    const key = v.findAll('[data-testid="day-key"]')[0]!;
    expect(key.classes()).toContain("font-bold");
    expect(key.classes()).not.toContain("text-accent");
    expect(key.classes()).not.toContain("text-muted-foreground");
    expect(v.get('[data-testid="today-dot"]').classes()).toContain("bg-(--plate-action)");
    const s = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    expect(s.findAll('[data-testid="day-key"]')[0]!.classes()).not.toContain("text-accent");
    expect(s.get('[data-testid="today-dot"]').classes()).toContain("bg-(--plate-action)");
  });

  test("aujourd'hui reste en gras quand il est le jour choisi", () => {
    const days = [{ ...day("done", 0), isToday: true }, day("none", 1)];
    const v = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    const [chosen, other] = v.findAll("button");
    expect(chosen!.classes()).toContain("font-semibold");
    expect(other!.classes()).not.toContain("font-semibold");
  });
});
