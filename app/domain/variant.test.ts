import { describe, expect, it } from "vitest";
import type { Seance, SeanceFrontmatter, Step } from "./schema.ts";
import { variantIssues } from "./variant.ts";

const st = (id: string, o: Partial<Step> = {}): Step => ({ id, label: id, ...o });

const base: Seance = {
  slug: "renfo",
  notes: "",
  title: "Renfo",
  phases: [
    { title: "Échauffement", steps: [st("aaa111", { dose: { duration: 300 } })] },
    {
      title: "Corps",
      steps: [
        st("bbb222", { dose: { sets: 3, reps: [10, 12], rest: 60 } }),
        st("ccc333", { dose: { hold: 30, side: true }, status: "caution" }),
        st("ddd444", { status: "paused" }),
      ],
    },
    { title: "Retour au calme", steps: [st("eee555", { dose: { hold: 30 } })] },
  ],
};

const light = (steps: Step[][], o: Partial<SeanceFrontmatter> = {}): SeanceFrontmatter => ({
  title: "Renfo léger",
  light: true,
  phases: steps.map((s, i) => ({ title: ["Échauffement", "Corps", "Retour"][i] ?? "X", steps: s })),
  ...o,
});

describe("variantIssues", () => {
  it("variante plus courte, doses égales ou plus basses : rien", () => {
    const v = light([
      [st("aaa111", { dose: { duration: 180 } })],
      [st("bbb222", { dose: { sets: 2, reps: 10, rest: 60 } })],
      [st("eee555", { dose: { hold: 30 } })],
    ]);
    expect(variantIssues(v, base)).toEqual([]);
  });

  it("light absent : refusé", () => {
    const v = light([[st("aaa111")]], { light: undefined });
    expect(variantIssues(v, base)).toEqual(["variante légère : `light: true` manquant"]);
  });

  it("dose plus haute que la base : refusée, champ nommé", () => {
    const v = light([[st("bbb222", { dose: { sets: 4, reps: 10 } })]]);
    expect(variantIssues(v, base)).toEqual([
      "étape bbb222 : sets plus haut que dans renfo (4 > 3)",
    ]);
  });

  it("intervalle : comparé par sa borne haute", () => {
    const ok = light([[st("bbb222", { dose: { reps: [8, 12] } })]]);
    const ko = light([[st("bbb222", { dose: { reps: [10, 14] } })]]);
    expect(variantIssues(ok, base)).toEqual([]);
    expect(variantIssues(ko, base)).toEqual([
      "étape bbb222 : reps plus haut que dans renfo (10-14 > 10-12)",
    ]);
    const floor = light([[st("bbb222", { dose: { reps: [11, 12] } })]]);
    expect(variantIssues(floor, base)).toEqual([
      "étape bbb222 : reps plus haut que dans renfo (11-12 > 10-12)",
    ]);
  });

  it("champ de dose absent de la base : refusé", () => {
    const v = light([[st("aaa111", { dose: { duration: 60, sets: 2 } })]]);
    expect(variantIssues(v, base)).toEqual(["étape aaa111 : sets absent de renfo"]);
  });

  it("repos plus long ou côté retiré : libres ; repos plus court refusé", () => {
    const v = light([
      [st("bbb222", { dose: { sets: 2, rest: 90 } }), st("ccc333", { status: "caution" })],
    ]);
    expect(variantIssues(v, base)).toEqual([]);
    const short = light([[st("bbb222", { dose: { sets: 2, rest: 30 } })]]);
    expect(variantIssues(short, base)).toEqual([
      "étape bbb222 : repos plus court que dans renfo (30 < 60)",
    ]);
  });

  it("prudence ou pause de la base : jamais levée", () => {
    const v = light([[st("ccc333", { dose: { hold: 20 } }), st("ddd444")]]);
    expect(variantIssues(v, base)).toEqual([
      "étape ccc333 : en prudence dans renfo, garder `status: caution`",
      "étape ddd444 : en pause dans renfo, garder `status: paused` ou la retirer",
    ]);
  });

  it("ordre des étapes reprises de la base : gardé", () => {
    const v = light([[st("eee555"), st("aaa111")]]);
    expect(variantIssues(v, base)).toEqual([
      "étape aaa111 : avant eee555 dans renfo, ordre à garder",
    ]);
  });

  it("étape nouvelle (id hors base) : acceptée ici", () => {
    const v = light([[st("zzz999", { slug: "marche" })]]);
    expect(variantIssues(v, base)).toEqual([]);
  });
});
