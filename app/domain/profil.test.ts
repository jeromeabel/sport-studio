import { describe, expect, it } from "vitest";
import { parseObjectifs } from "./profil.ts";

const P = "data/profil/objectifs.md";
const note = (fm: string) => `---\n${fm}\n---\n\nCorps.\n`;
const ok = `objectifs:
  - id: souplesse-hanches
    texte: Gagner en souplesse
    rang: prioritaire
    indicateur: amplitude
  - id: entretien-cardio
    texte: Entretenir le souffle
    rang: general`;

describe("parseObjectifs", () => {
  it("accepte deux objectifs", () => {
    const r = parseObjectifs(P, note(ok));
    expect(r.objectifs?.length).toBe(2);
    expect(r.errors).toEqual([]);
  });

  it("nom court : facultatif, 24 signes au plus", () => {
    const named = (court: string) =>
      ok.replace("    rang: general", `    court: ${court}\n    rang: general`);
    expect(parseObjectifs(P, note(named("Souffle"))).objectifs?.[1]?.court).toBe("Souffle");
    expect(parseObjectifs(P, note(named("x".repeat(25)))).errors.join()).toContain("court");
  });

  it("id en double", () => {
    const dup = ok.replace("id: entretien-cardio", "id: souplesse-hanches");
    const r = parseObjectifs(P, note(dup));
    expect(r.errors[0]).toContain("identifiant d'objectif en double : souplesse-hanches");
  });

  it("rang inconnu", () => {
    const r = parseObjectifs(P, note(ok.replace("general", "secondaire")));
    expect(r.errors.join("\n")).toContain("rang");
  });

  it("liste vide", () => {
    const r = parseObjectifs(P, note("objectifs: []"));
    expect(r.errors.length).toBeGreaterThan(0);
    expect(r.objectifs).toBeNull();
  });

  it("YAML invalide", () => {
    const r = parseObjectifs(P, note("objectifs: [a: : b"));
    expect(r.objectifs).toBeNull();
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0].startsWith(`${P} : `)).toBe(true);
  });
});
