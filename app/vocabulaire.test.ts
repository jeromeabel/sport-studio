import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

// Mots retirés au lot 19c : ils ne doivent plus apparaître comme libellés.
const OLD_WORDS = [
  "Déjà fait",
  "Je l'ai faite",
  "C'est fait",
  "Je passe",
  "Jamais essayé",
  "Pause notée",
  "Notée faite",
  "Marquer non faite",
  "Faire autre chose",
  "Changer de séance",
  "J'ai fait autre chose",
];

// Ancien texte gardé pour lire les relevés déjà écrits (mode `declare`).
const ALLOWED = [/^\s*declare: "Jamais essayé",\s*$/, /"Ça, c.est fait\."/]; // + phrase de fête (pas un libellé)

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(vue|ts)$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });

const stripComments = (src: string) =>
  src
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ""))
    .split("\n")
    .map((line) => line.replace(/(^|\s)\/\/.*$/, "$1"));

test("aucun ancien libellé du lot 19c", () => {
  const found: string[] = [];
  for (const dir of ["app/web", "app/domain"]) {
    for (const file of walk(dir)) {
      stripComments(readFileSync(file, "utf8")).forEach((line, i) => {
        if (ALLOWED.some((re) => re.test(line))) return;
        for (const word of OLD_WORDS) {
          if (line.toLowerCase().includes(word.toLowerCase()))
            found.push(`${file}:${i + 1} « ${word} »`);
        }
      });
    }
  }
  expect(found).toEqual([]);
});
