import { expect, test } from "vitest";
import { citedAnswer, plainAnswer } from "./claude-text";

const known = (s: string) => s !== "inconnu";

test("noms en gras, exercices connus une seule fois", () => {
  expect(
    citedAnswer(
      "\n\nFais [Pompe](exercice:pompe), puis [Pompe](exercice:pompe) ou [X](exercice:inconnu).",
      known,
    ),
  ).toEqual({ body: "Fais **Pompe**, puis **Pompe** ou **X**.", slugs: ["pompe"] });
});

test("un lien en train d'arriver ne montre que son nom", () => {
  for (const half of ["Fais [Pom", "Fais [Pom]", "Fais [Pom](exerc"]) {
    expect(citedAnswer(half, known)).toEqual({ body: "Fais Pom", slugs: [] });
  }
});

test("copie sans syntaxe", () => {
  expect(plainAnswer("\nFais [Pompe](exercice:pompe).")).toBe("Fais Pompe.");
});
