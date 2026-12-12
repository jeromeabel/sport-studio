import { describe, expect, test } from "vitest";
import { RetoursQuestions, retoursHtml, summaryLines, unknownAnswers } from "./retours.ts";

const doc = RetoursQuestions.parse({
  title: "Essai",
  date: "2026-01-02",
  items: [
    {
      id: "nom",
      question: "Quel nom ?",
      context: ["app/x.ts : NOM"],
      options: [
        { id: "a", label: "Alpha" },
        { id: "b", label: "Bêta" },
      ],
      current: "a",
    },
    { id: "image", question: "L'image va ?" },
    { id: "reste", question: "Et ça ?" },
  ],
});
const answers = (list: unknown[]) => ({ savedAt: "x", answers: list as never });

describe("questions", () => {
  test("identifiants uniques, option en place connue", () => {
    const bad = RetoursQuestions.safeParse({
      title: "x",
      date: "2026-01-02",
      items: [
        { id: "a", question: "?" },
        { id: "a", question: "?", current: "zzz" },
      ],
    });
    expect(bad.error?.issues.map((i) => i.message)).toEqual([
      "« a » en double",
      "option inconnue : zzz",
    ]);
  });
});

describe("résumé", () => {
  test("ce qui change, ce qui reste, ce qui manque", () => {
    const text = summaryLines(
      doc,
      answers([
        { id: "nom", choice: ["b"], note: "plus court" },
        { id: "image", choice: ["ok"] },
      ]),
    ).join("\n");
    expect(text).toContain(
      "## À appliquer\n\n- nom : Quel nom ?\n  → Bêta · « plus court »\n  où : app/x.ts : NOM",
    );
    expect(text).toContain("## Rien à changer\n\n- image");
    expect(text).toContain("## Sans réponse\n\n- reste");
  });
  test("garder l'option en place avec une note reste à lire", () => {
    const text = summaryLines(
      doc,
      answers([{ id: "nom", choice: ["a"], note: "mais en gras" }]),
    ).join("\n");
    expect(text).toContain("## À appliquer\n\n- nom");
  });
  test("réponses d'un ancien document signalées", () => {
    expect(
      unknownAnswers(
        doc,
        answers([
          { id: "nom", choice: ["z"] },
          { id: "vieux", choice: [] },
        ]),
      ),
    ).toEqual(["nom : option inconnue « z »", "question inconnue : vieux"]);
  });
});

test("page : le texte est échappé, le script ne peut pas être fermé", () => {
  const evil = RetoursQuestions.parse({
    title: "</script><b>",
    date: "2026-01-02",
    items: [{ id: "a", question: "<img src=x>" }],
  });
  const html = retoursHtml(evil, new Map(), "cle");
  expect(html).not.toContain("<b>");
  expect(html).not.toContain("<img src=x>");
  expect(html.match(/<\/script>/g)).toHaveLength(1);
});
