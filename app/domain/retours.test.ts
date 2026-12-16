import { describe, expect, test } from "vitest";
import {
  attachmentFiles,
  optionsOf,
  RetoursAnswers,
  RetoursQuestions,
  retoursHtml,
  summaryLines,
  unknownAnswers,
} from "./retours.ts";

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

describe("revue (v2a)", () => {
  const review = RetoursQuestions.parse({
    title: "Revue",
    date: "2026-01-02",
    items: [
      {
        id: "accueil",
        question: "L'accueil ?",
        scale: true,
        images: [{ src: "./a.png", label: "Accueil" }],
        rules: [
          { id: "un-plein", text: "Un seul bouton plein", affects: ["DayCard", "SeanceView"] },
        ],
      },
      { id: "autre", question: "Et ça ?", scale: true },
    ],
  });
  test("échelle à 4 crans, « Garder » seul ne demande rien", () => {
    expect(optionsOf(review.items[0]!).map((o) => o.id)).toEqual([
      "garder",
      "retoucher",
      "repenser",
      "explorer",
    ]);
    const text = summaryLines(review, answers([{ id: "autre", choice: ["garder"] }])).join("\n");
    expect(text).toContain("## Rien à changer\n\n- autre");
  });
  test("zones, règles et images jointes dans le résumé", () => {
    const a = answers([
      {
        id: "accueil",
        choice: ["garder"],
        marks: [{ img: 0, x: 10, y: 70.4, w: 80, h: 12, note: "trop serré" }],
        rules: [{ id: "un-plein", stance: "remettre", note: "deux pleins ici" }],
        attachments: ["data:image/png;base64,cG5n"],
      },
    ]);
    const text = summaryLines(review, a).join("\n");
    expect(text).toContain("## À appliquer");
    expect(text).toContain("  zone 1 (Accueil, x 10–90 %, y 70–82 %) : trop serré");
    expect(text).toContain(
      "  règle un-plein → Remettre en cause · « deux pleins ici » (touche : DayCard, SeanceView)",
    );
    expect(attachmentFiles(RetoursAnswers.parse(a))).toEqual([
      { name: "jointes/accueil-1.png", base64: "cG5n" },
    ]);
  });
  test("règle, cran ou image inconnus signalés", () => {
    expect(
      unknownAnswers(
        review,
        answers([
          {
            id: "accueil",
            choice: [],
            marks: [{ img: 3, x: 0, y: 0, w: 5, h: 5, note: "" }],
            rules: [
              { id: "vieille", stance: "garder" },
              { id: "un-plein", stance: "bof" },
            ],
          },
        ]),
      ),
    ).toEqual([
      "accueil : zone sur une image inconnue (4)",
      "accueil : règle inconnue « vieille »",
      "accueil : cran inconnu « bof »",
    ]);
  });
  test("image jointe d'un autre type refusée", () => {
    expect(
      RetoursAnswers.safeParse(
        answers([{ id: "a", choice: [], attachments: ["data:text/html;base64,PGI+"] }]),
      ).success,
    ).toBe(false);
  });
});
