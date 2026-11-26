import { zipSync } from "fflate";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { buildBundle } from "../domain/bundle";
import { checkStudio } from "../domain/studio";
import { loadStudioFiles } from "../node/load";
import { writeFileAtomic } from "../node/write";

const fail = (errors: string[]): never => {
  for (const e of errors) console.error(e);
  console.error(`compilation refusée : ${errors.length} erreur(s), aucun bundle écrit`);
  process.exit(1);
};

const localDate = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n, i) => String(n).padStart(i === 0 ? 4 : 2, "0"))
    .join("-");

const root = process.cwd();
const { studio, errors } = checkStudio(await loadStudioFiles(root));
if (errors.length > 0) fail(errors);

const now = new Date();
const bundle = buildBundle(studio, localDate(now), now.toISOString());
if (bundle.errors.length > 0) fail(bundle.errors);

const files: Record<string, Uint8Array> = { ...bundle.files };
for (const [target, source] of Object.entries(bundle.postures)) {
  files[target] = new Uint8Array(await readFile(join(root, source)));
}

const buildDir = join(root, "data", "build");
await mkdir(buildDir, { recursive: true });
const ignore = join(root, "data", ".gitignore");
await access(ignore).catch(() => writeFile(ignore, "build/\n"));
await writeFileAtomic(join(buildDir, "bundle.zip"), zipSync(files));
console.log(`data/build/bundle.zip : ${Object.keys(files).length} fichiers`);
