// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import type { CalMonth, CalMonthDay } from "../../domain/calendar";
import MonthGrid from "./MonthGrid.vue";

const day = (date: string, over: Partial<CalMonthDay> = {}): CalMonthDay => ({
  date,
  num: Number(date.slice(8)),
  isToday: false,
  past: false,
  mark: "none",
  subject: null,
  test: false,
  outside: false,
  ...over,
});

const month = (days: CalMonthDay[]): CalMonth => ({
  month: "2026-11",
  label: "Novembre 2026",
  prev: null,
  next: null,
  weeks: [{ monday: days[0]!.date, days }],
});

const dotOf = (date: string, days: CalMonthDay[]) =>
  mount(MonthGrid, { props: { month: month(days) } }).get(
    `[data-testid="cal-${date}"] [data-test-dot]`,
  );

describe("MonthGrid : point de test", () => {
  test("sur une tuile inversée (tenue), le point prend l'encre de la tuile", () => {
    const days = [day("2026-11-09", { mark: "done", test: true, past: true })];
    const dot = dotOf("2026-11-09", days);
    expect(dot.classes()).toContain("bg-select-foreground");
    expect(dot.classes()).not.toContain("bg-accent");
  });

  test("tenue et aujourd'hui : même encre de tuile", () => {
    const days = [day("2026-11-09", { mark: "done", test: true, isToday: true })];
    expect(dotOf("2026-11-09", days).classes()).toContain("bg-select-foreground");
  });

  test("sur une tuile non inversée, le point reste à l'accent", () => {
    const days = [
      day("2026-11-09", { mark: "planned", test: true }),
      day("2026-11-10", { mark: "none", test: true, isToday: true }),
    ];
    expect(dotOf("2026-11-09", days).classes()).toContain("bg-accent");
    expect(dotOf("2026-11-10", days).classes()).toContain("bg-accent");
  });
});
