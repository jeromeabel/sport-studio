import { describe, expect, it } from "vitest";
import { bilanIssues, isBilan } from "./bilan.ts";

const step = (id: string, extra: object = {}) => ({ id, label: `Étape ${id}`, ...extra });
const seance = (...steps: { id: string; label: string; repere?: string }[]) => ({
  phases: [{ steps }],
});
const reperes = new Map<string, { status?: "paused" }>([
  ["planche", {}],
  ["pause", { status: "paused" }],
  ["pont", {}],
]);

describe("isBilan", () => {
  it("vrai dès qu'une étape vise un test", () => {
    expect(isBilan(seance(step("a"), step("b", { repere: "planche" })))).toBe(true);
  });
  it("faux sans étape de test", () => {
    expect(isBilan(seance(step("a")))).toBe(false);
  });
});

describe("bilanIssues", () => {
  it("rien pour une séance ordinaire, même avec un slug inconnu ailleurs", () => {
    expect(bilanIssues(seance(step("a")), reperes)).toEqual([]);
  });
  it("accepte un bilan : échauffement puis tests", () => {
    const s = seance(step("a"), step("b", { repere: "planche" }), step("c", { repere: "pont" }));
    expect(bilanIssues(s, reperes)).toEqual([]);
  });
  it("test inconnu, message avec l'étape", () => {
    const [m, ...rest] = bilanIssues(seance(step("a"), step("b", { repere: "nope" })), reperes);
    expect(rest).toEqual([]);
    expect(m).toContain("étape b");
    expect(m).toContain("« nope » introuvable");
  });
  it("test en pause", () => {
    const [m] = bilanIssues(seance(step("a"), step("b", { repere: "pause" })), reperes);
    expect(m).toContain("étape b");
    expect(m).toContain("en pause");
  });
  it("test cité deux fois", () => {
    const s = seance(step("a"), step("b", { repere: "planche" }), step("c", { repere: "planche" }));
    const issues = bilanIssues(s, reperes);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("étape c");
    expect(issues[0]).toContain("deux fois");
  });
  it("test avant toute étape ordinaire", () => {
    const s = seance(step("b", { repere: "planche" }), step("a"));
    const issues = bilanIssues(s, reperes);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain("étape b");
    expect(issues[0]).toContain("échauffement");
  });
});
