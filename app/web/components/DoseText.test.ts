// @vitest-environment jsdom
import { mount } from "@vue/test-utils";
import { describe, expect, test } from "vitest";
import DoseText from "./DoseText.vue";

const dose = { sets: 3, reps: 10, rest: 60 };
const text = (props: object) => mount(DoseText, { props }).text();

describe("DoseText", () => {
  test("detail prime sur la dose de base", () => {
    expect(text({ detail: "10 pompes lentes", dose, base: dose })).toBe("10 pompes lentes");
  });
  test("dose de la semaine différente de la base : dose formatée, pas le detail", () => {
    expect(text({ detail: "3 × 10 pompes", dose, base: { sets: 3, reps: 8, rest: 60 } })).toBe(
      "3 × 10 rép. · repos 60 s",
    );
  });
  test("sans detail : dose formatée", () => {
    expect(text({ dose })).toBe("3 × 10 rép. · repos 60 s");
  });
  test("ajustée : dose formatée même avec detail", () => {
    expect(text({ detail: "10 pompes lentes", dose, adjusted: true })).toBe(
      "3 × 10 rép. · repos 60 s · ajusté",
    );
  });
  test("rien à afficher", () => {
    expect(text({})).toBe("");
  });
});
