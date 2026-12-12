/**
 * `pnpm figma:tokens [--stdout]` : jetons de `app/web/style.css` (couleurs des deux thèmes en
 * hexadécimal sRGB, longueurs et échelle de texte en px) → `data/figma/code-tokens.json`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { extractCodeTokens } from "../domain/figma-tokens.ts";

const root = resolve(import.meta.dirname, "../..");
const out = resolve(root, "data/figma/code-tokens.json");

try {
  const tokens = extractCodeTokens(readFileSync(resolve(root, "app/web/style.css"), "utf8"));
  const json = `${JSON.stringify(tokens, null, 2)}\n`;
  if (process.argv.includes("--stdout")) {
    process.stdout.write(json);
  } else {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, json);
    const n =
      Object.keys(tokens.colors).length +
      Object.keys(tokens.dimensions).length +
      Object.keys(tokens.text).length;
    console.log(`${n} jetons écrits : data/figma/code-tokens.json`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
