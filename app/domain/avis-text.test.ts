import { expect, test } from "vitest";
import { avisBlocks } from "./avis-text.ts";

test("titres, listes, citations et liens deviennent du texte simple", () => {
  expect(
    avisBlocks("### Bilan\n\n> - **marcher** [ici](http://x.test)\n---\nVoir [[note]]"),
  ).toEqual([
    { kind: "title", parts: [{ text: "Bilan", mark: false }] },
    { kind: "text", parts: [{ text: "• marcher ici", mark: false }] },
    { kind: "text", parts: [{ text: "Voir note", mark: false }] },
  ]);
});

test("les phrases montrées sont repérées dans le texte, sans le changer", () => {
  const [b] = avisBlocks("Il faut marcher un peu, puis courir.", ["marcher un peu", "courir"]);
  expect(b).toMatchObject({ kind: "text" });
  const parts = b!.kind === "table" ? [] : b!.parts;
  expect(parts.filter((p) => p.mark).map((p) => p.text)).toEqual(["marcher un peu", "courir"]);
  expect(parts.map((p) => p.text).join("")).toBe("Il faut marcher un peu, puis courir.");
});

test("un tableau est couché : une ligne par colonne", () => {
  expect(avisBlocks("| Côté | Force |\n| --- | --- |\n| Droit | 5 |")).toEqual([
    {
      kind: "table",
      rows: [
        ["Côté", "Droit"],
        ["Force", "5"],
      ],
    },
  ]);
});
