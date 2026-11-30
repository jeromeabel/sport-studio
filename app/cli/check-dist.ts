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

/** Ce que le service worker doit précacher pour que la séance tienne hors ligne. */
const PRECACHE_NEEDS: { label: string; test: (url: string) => boolean }[] = [
  { label: "index.html", test: (u) => u === "index.html" },
  { label: "assets/*.js", test: (u) => /^assets\/[^/]+\.js$/.test(u) },
  { label: "assets/*.css", test: (u) => /^assets\/[^/]+\.css$/.test(u) },
  { label: "assets/*.woff2", test: (u) => /^assets\/[^/]+\.woff2$/.test(u) },
];

/** URL du manifeste de précache injecté dans `sw.js`. */
export function precacheUrls(sw: string): string[] {
  return [...sw.matchAll(/"url":"([^"]+)"/g)].map((m) => m[1]!);
}

/** Ce qui manque au précache de `sw.js` (vide si tout y est). */
export function missingPrecache(sw: string): string[] {
  const urls = precacheUrls(sw);
  return PRECACHE_NEEDS.filter((n) => !urls.some(n.test)).map((n) => n.label);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = await checkDist("dist");
  if (hits.length > 0) {
    console.error(`Code du studio dans dist/ : ${hits.join(", ")}`);
    process.exit(1);
  }
  console.log("dist/ : aucun code du studio.");
  const missing = missingPrecache(await readFile(join("dist", "sw.js"), "utf8"));
  if (missing.length > 0) {
    console.error(`Précache du service worker incomplet, manque : ${missing.join(", ")}`);
    process.exit(1);
  }
  console.log("dist/sw.js : précache complet (index.html, js, css, woff2).");
}
