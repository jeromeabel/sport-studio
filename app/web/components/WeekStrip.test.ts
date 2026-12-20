// @vitest-environment jsdom
import { flushPromises, mount } from "@vue/test-utils";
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

const nav = { range: "23 – 29 nov.", relation: "Cette semaine" };

describe("WeekStrip", () => {
  const w = mount(WeekStrip, {
    props: {
      ...nav,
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
    const v = mount(WeekStrip, { props: { ...nav, days, selected: days[0]!.date } });
    const [chosen, today, other] = v.findAll("[data-testid=week-strip] button");
    expect(chosen!.classes()).toEqual(
      expect.arrayContaining(["bg-select", "text-select-foreground"]),
    );
    expect(chosen!.attributes("aria-current")).toBe("page");
    expect(chosen!.find('[data-testid="today-dot"]').exists()).toBe(false);
    // Sur la tuile inversée, la marque échange ses encres.
    expect(chosen!.find('[data-mark="done"]').classes()).toContain("bg-select-foreground");
    expect(today!.classes()).toEqual(expect.arrayContaining(["bg-surface", "font-semibold"]));
    expect(today!.find('[data-testid="today-dot"]').classes()).toContain("bg-current");
    expect(today!.attributes("aria-current")).toBe("date");
    expect(other!.classes()).toContain("bg-surface");
    expect(other!.classes()).not.toContain("font-semibold");
    expect(other!.find('[data-testid="today-dot"]').exists()).toBe(false);
    expect(other!.attributes("aria-current")).toBeUndefined();
  });

  test("numéro sur deux chiffres, jour en trois lettres, tuile ≥ 48 px de haut", () => {
    const v = mount(WeekStrip, {
      props: {
        ...nav,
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
      props: { ...nav, days: [day("done", 0), day("none", 1)], selected: "" },
    });
    const tiles = v.findAll("button[data-testid^=day-]");
    for (const t of tiles) expect(t.classes()).toContain("min-h-20");
    expect(v.findAll("[data-mark]")).toHaveLength(2);
  });

  test("aujourd'hui : jour en gras sans couleur, même point orange, choisi ou non", () => {
    const days = [{ ...day("done", 0), isToday: true }, day("none", 1)];
    const v = mount(WeekStrip, { props: { ...nav, days, selected: "" } });
    const key = v.findAll('[data-testid="day-key"]')[0]!;
    expect(key.classes()).toContain("font-bold");
    expect(key.classes()).not.toContain("text-accent");
    expect(key.classes()).not.toContain("text-muted-foreground");
    expect(v.get('[data-testid="today-dot"]').classes()).toContain("bg-current");
    const s = mount(WeekStrip, { props: { ...nav, days, selected: days[0]!.date } });
    expect(s.findAll('[data-testid="day-key"]')[0]!.classes()).not.toContain("text-accent");
    expect(s.get('[data-testid="today-dot"]').classes()).toContain("bg-current");
  });

  test("aujourd'hui reste en gras quand il est le jour choisi", () => {
    const days = [{ ...day("done", 0), isToday: true }, day("none", 1)];
    const v = mount(WeekStrip, { props: { ...nav, days, selected: days[0]!.date } });
    const [chosen, other] = v.findAll("[data-testid=week-strip] button");
    expect(chosen!.classes()).toContain("font-semibold");
    expect(other!.classes()).not.toContain("font-semibold");
  });

  test("feuilleter : dates toujours là, flèches ‹ ›", async () => {
    const v = mount(WeekStrip, { props: { ...nav, days: [day("done", 0)], selected: "" } });
    const head = v.get("[data-testid=week-nav]");
    expect(head.text()).toContain("23 – 29 nov.");
    expect(head.text()).toContain("Cette semaine");
    await v.get("[data-testid=week-prev]").trigger("click");
    await v.get("[data-testid=week-next]").trigger("click");
    expect(v.emitted("shift")).toEqual([[-1], [1]]);
  });

  test("glisser : la bande suit le doigt, puis change de semaine ; trop court, elle revient", async () => {
    const v = mount(WeekStrip, { props: { ...nav, days: [day("done", 0)], selected: "" } });
    const area = v.get("[data-testid=week-strip]").element.closest<HTMLElement>(".touch-pan-y")!;
    const at = (x: number, y = 0) => ({ touches: [{ clientX: x, clientY: y }] });
    const strip = v.get("[data-testid=week-strip]");
    const dragged = () => area.style.getPropertyValue("--drag");
    await flushPromises(); // écouteurs posés après le montage
    await strip.trigger("touchstart", at(200));
    await strip.trigger("touchmove", at(170));
    expect(dragged()).toBe("-30px");
    await strip.trigger("touchend");
    expect(dragged()).toBe("0px");
    expect(v.emitted("shift")).toBeUndefined();
    await strip.trigger("touchstart", at(200));
    await strip.trigger("touchmove", at(190, 60));
    expect(dragged()).toBe("0px"); // défilement vertical
    await strip.trigger("touchend");
    await strip.trigger("touchstart", at(200));
    await strip.trigger("touchmove", at(120));
    await strip.trigger("touchend");
    expect(v.emitted("shift")).toEqual([[1]]);
    expect(dragged()).toBe("0px");
    // La semaine change : le glissement part du doigt, dans le sens du temps.
    const first = day("done", 0);
    const moved = (date: string) => v.setProps({ days: [{ ...first, date }] });
    await moved("2027-01-04");
    expect(area.style.getPropertyValue("--from")).toBe("-80px");
    expect(area.style.getPropertyValue("--by")).toBe("1");
    await moved(first.date);
    expect(area.style.getPropertyValue("--from")).toBe("0px");
    expect(area.style.getPropertyValue("--by")).toBe("-1");
  });
});
