// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import type { Curve } from "../../domain/releve-curve";
import MiniCurve from "./MiniCurve.vue";

const curve: Curve = {
  caption: "",
  points: [
    { id: "a", date: "2026-11-30", text: "60", x: 0, height: 1 },
    { id: "b", date: "2026-12-01", text: "59,4", x: 0.5, height: 0.25 },
    { id: "c", date: "2026-12-02", text: "59,8", x: 1, height: 0.5 },
  ],
  lines: [{ height: 0, label: "ligne démo", text: "10" }],
};

describe("MiniCurve", () => {
  test("SVG décoratif 100 × 40, étiré, trait au premier plan", () => {
    const w = mount(MiniCurve, { props: { curve } });
    const svg = w.get("svg");
    expect(svg.attributes("viewBox")).toBe("0 0 100 40");
    expect(svg.attributes("preserveAspectRatio")).toBe("none");
    expect(svg.attributes("aria-hidden")).toBe("true");
    expect(w.get("[data-testid=mini-path]").attributes("style")).toContain("var(--foreground)");
  });

  test("points : marge de 4 en haut et en bas ; dernier en accent", () => {
    const w = mount(MiniCurve, { props: { curve } });
    // Hauteur 1 → y 4 ; hauteur 0,25 → y 28 ; hauteur 0,5 → y 20.
    expect(w.get("[data-testid=mini-path]").attributes("d")).toBe("M0 4 L50 28 L100 20");
    const last = w.get("[data-testid=mini-last]");
    expect(last.attributes("style")).toContain("var(--accent)");
    // Trait de longueur nulle à bout rond, épaisseur fixe : un rond, même étiré.
    expect([last.attributes("x1"), last.attributes("y1")]).toEqual(["100", "20"]);
    expect(last.attributes("vector-effect")).toBe("non-scaling-stroke");
  });

  test("lignes de repère en tirets, couleur de bordure, sans jugement", () => {
    const w = mount(MiniCurve, { props: { curve } });
    const line = w.get("[data-testid=mini-line]");
    expect(line.attributes("stroke-dasharray")).toBeDefined();
    expect(line.attributes("style")).toContain("var(--border-strong)");
    expect(line.attributes("y1")).toBe("36");
  });

  test("marches : segments horizontaux", () => {
    const w = mount(MiniCurve, { props: { curve, steps: true } });
    expect(w.get("[data-testid=mini-curve]").attributes("data-steps")).toBe("true");
    expect(w.get("[data-testid=mini-path]").attributes("d")).toBe("M0 4 H50 V28 H100 V20");
  });
});
