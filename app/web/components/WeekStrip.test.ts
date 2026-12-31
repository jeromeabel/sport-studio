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

  // Jour choisi = tuile inversée, aujourd'hui non choisi = contour à l'accent.
  test("jour choisi, aujourd'hui non choisi, autre : tuile inversée, contour et aria-current", () => {
    const days = [day("done", 0), { ...day("planned", 1), isToday: true }, day("none", 2)];
    const v = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    const [chosen, today, other] = v.findAll("[data-testid=week-strip] button");
    expect(chosen!.classes()).toEqual(
      expect.arrayContaining(["bg-select", "text-select-foreground"]),
    );
    expect(chosen!.attributes("aria-current")).toBe("page");
    expect(chosen!.classes()).toEqual(expect.arrayContaining(["border-2", "border-transparent"]));
    // Sur la tuile inversée, la marque échange ses encres.
    expect(chosen!.find('[data-mark="done"]').classes()).toContain("bg-select-foreground");
    expect(today!.classes()).toEqual(expect.arrayContaining(["bg-surface", "font-semibold"]));
    expect(today!.classes()).toEqual(expect.arrayContaining(["border-2", "border-accent"]));
    expect(today!.attributes("aria-current")).toBe("date");
    expect(other!.classes()).toContain("bg-surface");
    expect(other!.classes()).not.toContain("font-semibold");
    expect(other!.classes()).toEqual(expect.arrayContaining(["border-2", "border-transparent"]));
    expect(other!.attributes("aria-current")).toBeUndefined();
  });

  test("numéro sur deux chiffres, jour en trois lettres, tuile ≥ 48 px de haut", () => {
    const v = mount(WeekStrip, {
      props: {
        days: [{ ...day("none", 0), key: "lun", num: 1 }],
        selected: "",
      },
    });
    const b = v.find('[data-testid="day-lun"]');
    expect(b.text()).toContain("01");
    expect(b.text()).toContain("lun");
    // Même hauteur avec ou sans marque : feuilleter les semaines ne déplace rien.
    expect(b.classes()).toContain("min-h-20");
    expect(b.find("[data-mark]").exists()).toBe(true);
  });

  test("une marque dans la semaine : tuiles hautes, une marque par jour", () => {
    const v = mount(WeekStrip, {
      props: { days: [day("done", 0), day("none", 1)], selected: "" },
    });
    const tiles = v.findAll("button[data-testid^=day-]");
    for (const t of tiles) expect(t.classes()).toContain("min-h-20");
    expect(v.findAll("[data-mark]")).toHaveLength(2);
  });

  test("aujourd'hui : jour en gras, contour à l'accent, tuile pleine à l'accent s'il est choisi", () => {
    const days = [{ ...day("done", 0), isToday: true }, day("none", 1)];
    const v = mount(WeekStrip, { props: { days, selected: "" } });
    const key = v.findAll('[data-testid="day-key"]')[0]!;
    expect(key.classes()).toContain("font-bold");
    expect(key.classes()).not.toContain("text-accent");
    expect(key.classes()).not.toContain("text-muted-foreground");
    expect(v.get("button[aria-current]").classes()).toEqual(
      expect.arrayContaining(["bg-surface", "border-accent"]),
    );
    const s = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    expect(s.findAll('[data-testid="day-key"]')[0]!.classes()).not.toContain("text-accent");
    const tile = s.get("button[aria-current]").classes();
    expect(tile).toEqual(
      expect.arrayContaining(["bg-accent", "text-accent-foreground", "border-accent"]),
    );
    // Jamais l'accent contre la tuile inversée : contraste trop faible.
    expect(tile).not.toContain("bg-select");
  });

  test.each([
    ["done", ["bg-accent-foreground", "text-accent"]],
    ["planned", ["border-accent-foreground", "text-accent-foreground"]],
    ["dropped", ["border-dashed", "border-accent-foreground", "text-accent-foreground"]],
  ] as const)(
    "aujourd'hui choisi : la marque « %s » prend les encres de l'accent",
    (mark, inks) => {
      const days = [{ ...day(mark, 0), isToday: true }];
      const v = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
      expect(v.get("[data-mark]").classes()).toEqual(expect.arrayContaining([...inks]));
    },
  );

  test("aujourd'hui reste en gras quand il est le jour choisi", () => {
    const days = [{ ...day("done", 0), isToday: true }, day("none", 1)];
    const v = mount(WeekStrip, { props: { days, selected: days[0]!.date } });
    const [chosen, other] = v.findAll("[data-testid=week-strip] button");
    expect(chosen!.classes()).toContain("font-semibold");
    expect(other!.classes()).not.toContain("font-semibold");
  });

  test("figée : ni rangée de dates ni flèches, un toucher émet select", async () => {
    const days = [day("done", 0), day("none", 1)];
    const v = mount(WeekStrip, { props: { days, selected: "" } });
    expect(v.find("[data-testid=week-nav]").exists()).toBe(false);
    expect(v.find("[data-testid=week-next]").exists()).toBe(false);
    await v.get("[data-testid=day-d1]").trigger("click");
    expect(v.emitted("select")).toEqual([[days[1]!.date]]);
    expect(v.emitted("shift")).toBeUndefined();
  });
});
