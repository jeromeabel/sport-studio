/**
 * `pnpm figma:diff [export.json] [--tolerance n]` : écarts entre les jetons de `app/web/style.css`
 * et un export Figma (extrait en lecture seule du skill `figma`, par défaut
 * `data/figma/export.json`), à travers `design/figma-token-map.json`.
 * Sortie : 0 sans écart, 1 avec écarts, 2 si l'export ou la table est illisible.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { diffTokens, FigmaExport, formatGaps, TokenMap } from "../domain/figma-diff.ts";
import { extractCodeTokens } from "../domain/figma-tokens.ts";

const root = resolve(import.meta.dirname, "../..");
const args = process.argv.slice(2);
const at = args.indexOf("--tolerance");
const tolerance = at === -1 ? undefined : Number(args[at + 1]);
const file = args.find((a, i) => !a.startsWith("--") && (at === -1 || i !== at + 1));
const exportPath = resolve(root, file ?? "data/figma/export.json");

const fail = (message: string): never => {
  console.error(message);
  process.exit(2);
};

if (tolerance !== undefined && !(Number.isFinite(tolerance) && tolerance >= 0))
  fail("--tolerance attend un nombre (écart admis par canal de couleur, 0-255).");
if (!existsSync(exportPath))
  fail(
    `Export Figma absent : ${exportPath}\nLe skill « figma » (mode vérifier) l'écrit avec un extrait en lecture seule.`,
  );

try {
  const figma = FigmaExport.parse(JSON.parse(readFileSync(exportPath, "utf8")));
  const map = TokenMap.parse(
    JSON.parse(readFileSync(resolve(root, "design/figma-token-map.json"), "utf8")),
  );
  const code = extractCodeTokens(readFileSync(resolve(root, "app/web/style.css"), "utf8"));
  const gaps = diffTokens(code, figma, map, { colorTolerance: tolerance });
  for (const line of formatGaps(gaps)) console.log(line);
  if (gaps.length > 0) process.exit(1);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
