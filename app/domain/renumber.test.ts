import { describe, expect, it } from "vitest";
import { applyRenumber, applyRenumberDebut, renumberJournal, renumberMap } from "./renumber";

const AVANT = ["Sol", "Surélevé", "Une jambe", "Dos surélevé"];
const APRES = ["Sol", "Dos surélevé", "Surélevé", "Une jambe"];

describe("renumberMap", () => {
  it("donne ancien rang → nouveau rang, seulement pour ceux qui bougent", () => {
    expect(renumberMap(AVANT, APRES)).toEqual({ 2: 3, 3: 4, 4: 2 });
  });

  it("table vide si rien ne bouge", () => {
    expect(renumberMap(AVANT, AVANT)).toEqual({});
  });

  it("null si un libellé disparaît ou apparaît", () => {
    expect(renumberMap(AVANT, ["Sol", "Autre", "Une jambe", "Dos surélevé"])).toBeNull();
    expect(renumberMap([...AVANT, "Ancien"], APRES)).toBeNull();
  });

  it("accepte des niveaux ajoutés à la fin depuis la révision, pas insérés", () => {
    expect(renumberMap(AVANT, [...APRES, "Neuf"])).toEqual({ 2: 3, 3: 4, 4: 2 });
    expect(renumberMap(AVANT, ["Neuf", ...APRES])).toBeNull();
  });

  it("null si un libellé est en double", () => {
    expect(renumberMap(["A", "A"], ["A", "A"])).toBeNull();
  });
});

describe("applyRenumber", () => {
  const map = { 2: 3, 3: 4, 4: 2 };

  it("remappe la valeur quand le texte colle à l'ancien libellé", () => {
    expect(applyRenumber({ value: 2, text: "Surélevé" }, map, AVANT)).toEqual({
      value: 3,
      text: "Surélevé",
    });
  });

  it("laisse un relevé dont le texte ne colle pas", () => {
    const r = { value: 2, text: "Autre texte" };
    expect(applyRenumber(r, map, AVANT)).toBe(r);
  });

  it("laisse un rang qui ne bouge pas", () => {
    const r = { value: 1, text: "Sol" };
    expect(applyRenumber(r, map, AVANT)).toBe(r);
  });

  it("laisse la valeur 0 (réponse de départ)", () => {
    const r = { value: 0, text: "" };
    expect(applyRenumber(r, map, AVANT)).toBe(r);
  });
});

describe("applyRenumberDebut", () => {
  it("suit la table, sinon inchangé", () => {
    expect(applyRenumberDebut(2, { 2: 3 })).toBe(3);
    expect(applyRenumberDebut(1, { 2: 3 })).toBe(1);
    expect(applyRenumberDebut(undefined, { 2: 3 })).toBeUndefined();
  });
});

describe("renumberJournal", () => {
  const repere = {
    slug: "pont",
    kind: "palier",
    paliers: APRES,
    renumbers: [{ id: "r1", avant: AVANT }],
  };
  const rel = (id: string, value: number, text: string, slug = "pont") => ({
    kind: "releve",
    id,
    repere: slug,
    value,
    text,
  });

  it("remappe les relevés dont le texte colle, laisse les autres", () => {
    const entries = [
      rel("a", 2, "Surélevé"),
      rel("b", 2, "autre texte"),
      rel("c", 2, "Surélevé", "autre-repere"),
      { kind: "note", id: "n" },
    ];
    const { changed, keys } = renumberJournal(entries, [repere], new Set());
    expect(changed).toEqual([rel("a", 3, "Surélevé")]);
    expect(keys).toEqual(["pont/r1"]);
  });

  it("n'applique pas deux fois", () => {
    const { changed, keys } = renumberJournal(
      [rel("a", 2, "Surélevé")],
      [repere],
      new Set(["pont/r1"]),
    );
    expect(changed).toEqual([]);
    expect(keys).toEqual([]);
  });

  it("marque la révision appliquée même sans relevé à changer", () => {
    expect(renumberJournal([], [repere], new Set()).keys).toEqual(["pont/r1"]);
  });

  it("ignore une révision qui n'est pas une permutation", () => {
    const bad = { ...repere, renumbers: [{ id: "x", avant: ["a", "b"] }] };
    expect(renumberJournal([rel("a", 2, "Surélevé")], [bad], new Set()).changed).toEqual([]);
  });
});

describe("relevé noté par côté (lot 20)", () => {
  const map = { 2: 3, 3: 4, 4: 2 };

  it("remappe chaque côté et garde le niveau du moins haut", () => {
    const r = { value: 2, text: "Surélevé", sides: { left: 2, right: 4 } };
    expect(applyRenumber(r, map, AVANT)).toEqual({
      value: 2,
      text: "Dos surélevé",
      sides: { left: 3, right: 2 },
    });
  });

  it("remappe l'autre côté même si le niveau retenu ne bouge pas", () => {
    const r = { value: 1, text: "Sol", sides: { left: 1, right: 2 } };
    expect(applyRenumber(r, map, AVANT)).toEqual({ ...r, sides: { left: 1, right: 3 } });
    const none = { value: 0, text: "Pas encore", sides: { left: 0, right: 2 } };
    expect(applyRenumber(none, map, AVANT)).toEqual({ ...none, sides: { left: 0, right: 3 } });
  });

  it("laisse un texte qui ne colle pas", () => {
    const r = { value: 2, text: "Autre", sides: { left: 2, right: 3 } };
    expect(applyRenumber(r, map, AVANT)).toBe(r);
  });
});

describe("relevé dont le texte porte une quantité", () => {
  const map = { 2: 3, 3: 4, 4: 2 };

  it("remappe le rang et garde le texte et la quantité", () => {
    const s30 = { value: 2, text: "Surélevé, 30 s", amount: 30 };
    expect(applyRenumber(s30, map, AVANT)).toEqual({ ...s30, value: 3 });
    const x15 = { value: 4, text: "Dos surélevé, 15 fois", amount: 15 };
    expect(applyRenumber(x15, map, AVANT)).toEqual({ ...x15, value: 2 });
  });

  it("laisse un texte dont la quantité ou le libellé ne colle pas", () => {
    const other = { value: 2, text: "Surélevé, 20 s", amount: 30 };
    expect(applyRenumber(other, map, AVANT)).toBe(other);
    const none = { value: 2, text: "Surélevé, 30 s" };
    expect(applyRenumber(none, map, AVANT)).toBe(none);
    const label = { value: 2, text: "Autre, 30 s", amount: 30 };
    expect(applyRenumber(label, map, AVANT)).toBe(label);
  });

  it("par côté : garde la quantité si le même niveau reste retenu", () => {
    const r = { value: 2, text: "Surélevé, 30 s", amount: 30, sides: { left: 2, right: 3 } };
    expect(applyRenumber(r, map, AVANT)).toEqual({
      ...r,
      value: 3,
      sides: { left: 3, right: 4 },
    });
  });

  it("par côté : retire la quantité si le niveau retenu passe à l'autre côté", () => {
    const r = { value: 2, text: "Surélevé, 30 s", amount: 30, sides: { left: 2, right: 4 } };
    expect(applyRenumber(r, map, AVANT)).toEqual({
      value: 2,
      text: "Dos surélevé",
      sides: { left: 3, right: 2 },
    });
  });
});
