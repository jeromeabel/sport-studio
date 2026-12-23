import { describe, expect, test } from "vitest";
import {
  addDatedLine,
  addPart,
  partText,
  plainNote,
  renderNote,
  replacePart,
  splitParts,
  type Block,
} from "./note-parts.ts";

const NOTE = "# Titre\n\nIntro.\n\n## Un\n\n- a\n- b\n\n## Deux\n\nfin";

describe("splitParts", () => {
  test("une partie par titre, bout à bout, sans rien perdre", () => {
    const parts = splitParts(NOTE);
    expect(parts.map((p) => [p.title, p.level])).toEqual([
      ["Titre", 1],
      ["Un", 2],
      ["Deux", 2],
    ]);
    expect(parts.map((p) => NOTE.slice(p.start, p.end)).join("")).toBe(NOTE);
  });

  test("frontmatter hors des parties ; texte avant le premier titre = partie sans titre", () => {
    const text = "---\na: 1\n# pas un titre\n---\n\nAvant.\n\n# Un #\ntexte\n";
    const parts = splitParts(text);
    expect(parts.map((p) => p.title)).toEqual(["", "Un"]);
    expect(text.slice(0, parts[0]!.start)).toBe("---\na: 1\n# pas un titre\n---\n");
  });

  test("un titre dans un bloc de code n'en est pas un", () => {
    expect(
      splitParts("# A\n```sh\n# b\n```\n~~~\n## c\n```\n~~~\n## D\n").map((p) => p.title),
    ).toEqual(["A", "D"]);
  });

  test("ni titre ni texte : aucune partie", () => {
    expect(splitParts("")).toEqual([]);
    expect(splitParts("\uFEFF\r\n")).toEqual([]);
    expect(splitParts("#hashtag\n").map((p) => p.title)).toEqual([""]);
  });
});

describe("écriture par partie, à l'octet près", () => {
  test("remplacer : le reste ne bouge pas, les lignes vides de fin sont gardées", () => {
    expect(replacePart(NOTE, 1, "## Un\n\n- c")).toBe(
      "# Titre\n\nIntro.\n\n## Un\n\n- c\n\n## Deux\n\nfin",
    );
    expect(replacePart(NOTE, 2, "## Deux\n\nautre\n\n")).toBe(NOTE.replace("fin", "autre"));
  });

  test("remplacer par le même texte = le même fichier (BOM, CRLF, sans retour final)", () => {
    for (const text of [
      NOTE,
      `\uFEFF${NOTE.replace(/\n/g, "\r\n")}`,
      `---\nx: 1\n---\n${NOTE}\n\n`,
    ]) {
      splitParts(text).forEach((_, i) => {
        expect(replacePart(text, i, partText(text, i))).toBe(text);
      });
    }
  });

  test("CRLF : le nouveau texte prend les fins de ligne du fichier", () => {
    const text = "\uFEFF# A\r\n\r\nx\r\n\r\n# B\r\n";
    expect(partText(text, 0)).toBe("# A\n\nx");
    expect(replacePart(text, 0, "# A\n\ny\nz")).toBe("\uFEFF# A\r\n\r\ny\r\nz\r\n\r\n# B\r\n");
  });

  test("vider une partie la retire", () => {
    expect(replacePart(NOTE, 1, " \n")).toBe("# Titre\n\nIntro.\n\n## Deux\n\nfin");
  });

  test("un bloc de code pas fermé avalerait la suite : refusé", () => {
    expect(() => replacePart(NOTE, 1, "## Un\n```\nx")).toThrow("bloc de code");
    expect(() => replacePart(NOTE, 9, "x")).toThrow("introuvable");
  });

  test("ajouter une partie à la fin", () => {
    expect(addPart(NOTE, "Trois", "texte\n")).toBe(`${NOTE}\n\n## Trois\n\ntexte\n`);
    expect(addPart("", "Un", "")).toBe("## Un\n");
    expect(addPart("# A\r\n", "B\nC", "x\ny")).toBe("# A\r\n\r\n## B C\r\n\r\nx\r\ny\r\n");
    expect(() => addPart(NOTE, "  ", "x")).toThrow("titre");
  });

  test("ligne datée : à la suite de la liste, sinon après une ligne vide", () => {
    expect(addDatedLine(NOTE, 1, "2026-12-22", " c\nd ")).toBe(
      NOTE.replace("- b\n", "- b\n- 2026-12-22 : c d\n"),
    );
    expect(addDatedLine(NOTE, 2, "2026-12-22", "c")).toBe(`${NOTE}\n\n- 2026-12-22 : c`);
    expect(() => addDatedLine(NOTE, 1, "2026-12-22", " ")).toThrow("vide");
  });
});

describe("renderNote", () => {
  const text = (b: Block): string => JSON.stringify(b);

  test("titres, paragraphes, listes, citation, code, filet", () => {
    const blocks = renderNote(
      "# A\n\nun\ndeux\n\n- x\n  suite\n  - y\n1. z\n\n> cite\n\n```\n# code\n```\n\n---\n",
    );
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "paragraph",
      "list",
      "list",
      "quote",
      "code",
      "rule",
    ]);
    expect(blocks[1]).toEqual({ type: "paragraph", inlines: [{ type: "text", text: "un deux" }] });
    expect(blocks[2]).toEqual({
      type: "list",
      ordered: false,
      items: [
        { depth: 0, inlines: [{ type: "text", text: "x suite" }] },
        { depth: 1, inlines: [{ type: "text", text: "y" }] },
      ],
    });
  });

  test("tableau", () => {
    expect(renderNote("| a | b |\n| --- | :-: |\n| 1 | **2** |\n| 3 |\n")).toEqual([
      {
        type: "table",
        head: [[{ type: "text", text: "a" }], [{ type: "text", text: "b" }]],
        rows: [
          [[{ type: "text", text: "1" }], [{ type: "strong", text: "2" }]],
          [[{ type: "text", text: "3" }], []],
        ],
      },
    ]);
  });

  test("gras, italique, code, liens ; un lien interne devient son texte", () => {
    const [p] = renderNote("**g** *i* `c*d*` [s](https://a.test/x) [[note|nom]] [[autre]] 2*3*4");
    expect(p).toEqual({
      type: "paragraph",
      inlines: [
        { type: "strong", text: "g" },
        { type: "text", text: " " },
        { type: "em", text: "i" },
        { type: "text", text: " " },
        { type: "code", text: "c*d*" },
        { type: "text", text: " " },
        { type: "link", text: "s", href: "https://a.test/x" },
        { type: "text", text: " nom autre 2*3*4" },
      ],
    });
  });

  test("HTML, image distante et lien javascript : du texte, rien d'autre", () => {
    const md =
      '<script>alert(1)</script>\n\n![x](https://a.test/i.png)\n\n[y](javascript:alert(1))\n\n<img src="https://a.test/j.png">';
    for (const b of renderNote(md)) {
      expect(b.type).toBe("paragraph");
      expect(text(b)).not.toContain("href");
    }
    expect(text(renderNote(md)[0]!)).toContain("<script>");
  });

  test("frontmatter absent du rendu", () => {
    expect(renderNote("---\na: 1\n---\n# A\n").map((b) => b.type)).toEqual(["heading"]);
  });
});

describe("plainNote", () => {
  test("une ligne, sans signe Markdown", () => {
    expect(
      plainNote("**Renfo du haut** : `3` séries\n\n- un *mot*\n- [lien](https://a.fr/x)"),
    ).toBe("Renfo du haut : 3 séries · un mot · lien");
    expect(plainNote("")).toBe("");
  });
});

describe("bloc de code sous une puce", () => {
  test("gardé ligne à ligne, la liste reprend après", () => {
    const md = "- a\n    - b\n    ```\n    un\n      deux\n    ```\n    - c\n";
    const blocks = renderNote(md);
    expect(blocks.map((b) => b.type)).toEqual(["list", "code", "list"]);
    expect(blocks[1]).toEqual({ type: "code", text: "un\n  deux" });
  });

  test("jamais fermé : le texte reste visible", () => {
    expect(plainNote("- a\n    ```\n    un\n")).toContain("un");
  });
});
