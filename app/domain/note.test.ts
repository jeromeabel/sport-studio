import { expect, test } from "vitest";
import {
  hasFrontmatterComments,
  joinCues,
  NoteError,
  parseNote,
  serializeNote,
  splitCues,
  variantsOf,
} from "./note.ts";

test("aller-retour", () => {
  const data = { name: "Planche", dose: { sets: 3, hold: 30 } };
  const text = serializeNote(data, "- Coudes sous les épaules\n");
  expect(text).toContain("dose: { sets: 3, hold: 30 }");
  expect(parseNote(text)).toEqual({ data, body: "- Coudes sous les épaules\n" });
});
test("sans frontmatter → NoteError", () => {
  expect(() => parseNote("# titre")).toThrow(NoteError);
});
test("YAML cassé → NoteError", () => {
  expect(() => parseNote("---\nname: [\n---\n")).toThrow(NoteError);
});
test("cues en tête, puis texte libre", () => {
  expect(splitCues("\n- A\n- B\n\nNotes libres\n")).toEqual({
    cues: ["A", "B"],
    rest: "Notes libres\n",
  });
  expect(splitCues("Texte\n- pas une cue\n")).toEqual({
    cues: [],
    rest: "Texte\n- pas une cue\n",
  });
});
test("joinCues inverse splitCues", () => {
  expect(splitCues(joinCues(["A"], "Notes\n"))).toEqual({ cues: ["A"], rest: "Notes\n" });
});
test("dose imbriquée et postures en flow, le reste en bloc", () => {
  const data = {
    phases: [{ steps: [{ id: "a", dose: { reps: 8 } }] }],
    postures: [{ image: "a.png", label: "Départ" }],
    zones: ["dos"],
  };
  const text = serializeNote(data, "");
  expect(text).toContain("dose: { reps: 8 }");
  expect(text).toContain("- { image: a.png, label: Départ }");
  expect(text).toContain("zones:\n  - dos");
  expect(parseNote(text).data).toEqual(data);
});
test("frontmatter vide ou scalaire → NoteError ; corps vide accepté", () => {
  expect(() => parseNote("---\njuste du texte\n---\n")).toThrow(NoteError);
  expect(parseNote("---\n---\n")).toEqual({ data: {}, body: "" });
  expect(parseNote("---\na: 1\n---\n")).toEqual({ data: { a: 1 }, body: "" });
});

test("hasFrontmatterComments", () => {
  expect(hasFrontmatterComments("---\nname: x # c\n---\n")).toBe(true);
  expect(hasFrontmatterComments("---\n# titre\nname: x\n---\n")).toBe(true);
  expect(hasFrontmatterComments("---\nname: x\n---\n")).toBe(false);
  expect(hasFrontmatterComments("---\nname: x\n---\ncorps # pas un commentaire\n")).toBe(false);
});

const BOM = String.fromCharCode(0xfeff);

test("BOM et CRLF : frontmatter et cues lus", () => {
  const lf = "---\nname: x\n---\n- cue\n";
  for (const text of [
    `${BOM}${lf}`,
    lf.replace(/\n/g, "\r\n"),
    `${BOM}${lf.replace(/\n/g, "\r\n")}`,
  ]) {
    const { data, body } = parseNote(text);
    expect(data).toEqual({ name: "x" });
    expect(splitCues(body).cues).toEqual(["cue"]);
  }
  expect(hasFrontmatterComments(`${BOM}---\r\nname: x # c\r\n---\r\n`)).toBe(true);
});

test("cue réduit à un `-` nu : ignoré, la liste continue", () => {
  const { body } = parseNote("---\nname: x\n---\n- a\n-\n- b\n");
  expect(splitCues(body).cues).toEqual(["a", "b"]);
});

test("variantsOf : la liste sous « Variantes et repères : », rien d'autre", () => {
  expect(
    variantsOf(
      "Variantes et repères :\n\n- Plus facile : au mur\n- Plus dur : lent\n\nMigré.\n\n- autre liste\n",
    ),
  ).toEqual(["Plus facile : au mur", "Plus dur : lent"]);
  expect(variantsOf("Note libre.\n\n- une puce\n")).toEqual([]);
  expect(variantsOf("Variantes et repères :\n\nMigré.\n\n- une puce\n")).toEqual([]);
  expect(variantsOf("")).toEqual([]);
});

test("variantes : lire puis réécrire la note rend le même texte", () => {
  const body =
    "- Départ : debout\n- Geste : plier\n\nVariantes et repères :\n\n- Plus facile : au mur\n\nMigré.\n";
  const { cues, rest } = splitCues(body);
  expect(variantsOf(rest)).toEqual(["Plus facile : au mur"]);
  expect(joinCues(cues, rest)).toBe(body);
});
