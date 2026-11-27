import { access, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { compileBundleZip } from "../node/bundle-zip";
import { writeFileAtomic } from "../node/write";

const localDate = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n, i) => String(n).padStart(i === 0 ? 4 : 2, "0"))
    .join("-");

const root = process.cwd();
const now = new Date();
const result = await compileBundleZip(root, localDate(now), now.toISOString());
if (!("zip" in result)) {
  for (const e of result.errors) console.error(e);
  console.error(`compilation refusée : ${result.errors.length} erreur(s), aucun bundle écrit`);
  process.exit(1);
}

const buildDir = join(root, "data", "build");
await mkdir(buildDir, { recursive: true });
const ignore = join(root, "data", ".gitignore");
await access(ignore).catch(() => writeFile(ignore, "build/\n"));
await writeFileAtomic(join(buildDir, "bundle.zip"), result.zip);
console.log(`data/build/bundle.zip : ${result.count} fichiers`);
