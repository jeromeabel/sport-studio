import { readdir, readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const FORBIDDEN = ["/api/studio", "StudioLayout"];
const TEXT = /\.(js|mjs|css|html|json|webmanifest|map|svg|txt)$/;

async function files(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)])),
  );
  return nested.flat();
}

/** Fichiers texte de `dir` (chemins relatifs) qui contiennent du code du studio. */
export async function checkDist(dir: string): Promise<string[]> {
  const hits: string[] = [];
  for (const file of (await files(dir)).sort()) {
    if (!TEXT.test(file)) continue;
    const text = await readFile(file, "utf8");
    if (FORBIDDEN.some((w) => text.includes(w))) hits.push(relative(dir, file));
  }
  return hits;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = await checkDist("dist");
  if (hits.length > 0) {
    console.error(`Code du studio dans dist/ : ${hits.join(", ")}`);
    process.exit(1);
  }
  console.log("dist/ : aucun code du studio.");
}
