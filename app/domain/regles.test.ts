import { describe, expect, test } from "vitest";
import { parseRegles, unknownCibles } from "./regles.ts";

const note = (yaml: string) => `---\n${yaml}\n---\n`;
const SECRET = "raison très privée";

describe("parseRegles", () => {
  test("les quatre genres", () => {
    const { regles, errors } = parseRegles(
      note(`regles:
  - { id: r-un, genre: pas-de-suite, cible: velo, pourquoi: a, origine: moi }
  - { id: r-deux, genre: max-semaine, cible: velo, valeur: 2, pourquoi: b, origine: usage }
  - { id: r-trois, genre: max-minutes, cible: velo, valeur: 40, pourquoi: c, origine: moi }
  - { id: r-quatre, genre: attente, cible: pompe, pourquoi: d, origine: soignant }`),
    );
    expect(errors).toEqual([]);
    expect(regles.map((r) => r.id)).toEqual(["r-un", "r-deux", "r-trois", "r-quatre"]);
    expect(regles[1]!.valeur).toBe(2);
  });

  test("aucune règle : ni règle ni erreur", () => {
    expect(parseRegles(note("regles: []"))).toEqual({ regles: [], errors: [] });
  });

  test.each([
    ["genre: max-semaine, cible: velo", "« valeur » obligatoire pour « max-semaine »"],
    ["genre: attente, cible: velo, valeur: 2", "« valeur » interdite pour « attente »"],
    ["genre: max-minutes, cible: pompe, valeur: 9", "« max-minutes » vise une activité"],
    ["genre: autre, cible: velo", "champ « genre » invalide"],
    ["genre: attente", "champ « cible » invalide"],
    ["genre: attente, cible: velo, extra: 1", "champ inconnu"],
  ])("%s → erreur sans le texte", (fields, reason) => {
    const { regles, errors } = parseRegles(
      note(`regles:
  - { id: bonne, genre: attente, cible: velo, pourquoi: ok, origine: moi }
  - { id: r-un, ${fields}, pourquoi: ${SECRET}, origine: moi }`),
    );
    expect(errors).toEqual([`data/profil/regles.md : règle « r-un » : ${reason}`]);
    expect(regles.map((r) => r.id)).toEqual(["bonne"]);
  });

  test("identifiant en double, identifiant illisible", () => {
    const { errors } = parseRegles(
      note(`regles:
  - { id: r-un, genre: attente, cible: velo, pourquoi: ${SECRET}, origine: moi }
  - { id: r-un, genre: attente, cible: velo, pourquoi: ${SECRET}, origine: moi }
  - { id: "${SECRET}", genre: attente, cible: velo, pourquoi: x, origine: moi }`),
    );
    expect(errors).toEqual([
      "data/profil/regles.md : règle « r-un » : identifiant en double",
      "data/profil/regles.md : règle « n° 3 » : champ « id » invalide",
    ]);
  });

  test("YAML cassé ou liste absente : le fichier, jamais son texte", () => {
    for (const text of [note(`regles:\n  - pourquoi: "${SECRET}`), note("autre: 1"), SECRET]) {
      const { regles, errors } = parseRegles(text);
      expect(regles).toEqual([]);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatch(/^data\/profil\/regles\.md : /);
      expect(errors[0]).not.toContain(SECRET);
    }
  });
});

test("une cible inconnue est signalée : la règle ne préviendrait jamais", () => {
  const { regles } = parseRegles(
    note(`regles:
  - { id: r-un, genre: attente, cible: pompee, pourquoi: ${SECRET}, origine: moi }
  - { id: r-deux, genre: attente, cible: pousser, pourquoi: x, origine: moi }
  - { id: r-trois, genre: attente, cible: velo, pourquoi: x, origine: moi }
  - { id: r-quatre, genre: attente, cible: haut, pourquoi: x, origine: moi }
  - { id: r-cinq, genre: attente, cible: pompe, pourquoi: x, origine: moi }`),
  );
  const studio = { seances: [{ slug: "haut" }], exercises: [{ slug: "pompe" }] };
  expect(unknownCibles(regles, studio)).toEqual([
    "data/profil/regles.md : règle « r-un » : cible « pompee » inconnue",
  ]);
});
