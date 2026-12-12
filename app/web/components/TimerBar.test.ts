// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import TimerBar from "./TimerBar.vue";

const fill = (w: ReturnType<typeof mount>) => w.get("[data-testid=timer-bar-fill]");

describe("TimerBar", () => {
  test("la part restante donne la largeur ; elle avance en linéaire", () => {
    const w = mount(TimerBar, { props: { fraction: 0.25 } });
    expect(fill(w).attributes("style")).toContain("width: 25%");
    expect(fill(w).classes()).toContain("transition-[width]");
    expect(w.get("[data-testid=timer-bar]").attributes("data-paused")).toBe("false");
    expect(w.get("[data-testid=timer-bar]").attributes("aria-hidden")).toBe("true");
  });

  test("figée en pause : plus d'animation", () => {
    const w = mount(TimerBar, { props: { fraction: 0.5, frozen: true } });
    expect(fill(w).classes()).not.toContain("transition-[width]");
    expect(w.get("[data-testid=timer-bar]").attributes("data-paused")).toBe("true");
  });

  test("couleurs du minuteur, jamais de vert ni de rouge", () => {
    const w = mount(TimerBar, { props: { fraction: 1 } });
    expect(w.get("[data-testid=timer-bar]").classes()).toContain("bg-timer-ring-track");
    expect(fill(w).classes()).toContain("bg-timer-ring");
  });
});
