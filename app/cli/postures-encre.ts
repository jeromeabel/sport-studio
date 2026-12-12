import { ARROW_MIN } from "../domain/posture-ink.ts";
import { encre, ORIGINALS } from "../node/postures-encre.ts";

const args = process.argv.slice(2);
const write = args.includes("--ecrire");
const only = args.filter((a) => !a.startsWith("--"));
const unknown = args.filter((a) => a.startsWith("--") && a !== "--ecrire");
if (unknown.length || only.some((n) => !/^[a-z0-9-]+\.png$/.test(n))) {
  console.error("usage : pnpm postures:encre [<image.png> …] [--ecrire]");
  process.exit(1);
}

const rows = await encre(process.cwd(), write, only);
const missing = only.filter((n) => !rows.some((r) => r.path.endsWith(`/${n}`)));
for (const n of missing) console.error(`introuvable : ${n}`);
for (const r of rows) if (r.state === "error") console.log(`REFUS  ${r.path} : ${r.error}`);
const converted = rows.filter((r) => r.state === "converted");
const doubts = converted.filter((r) => r.doubtful);
if (doubts.length) {
  console.log("À regarder (flèche incertaine, ou vêtement pris pour une flèche) :");
  for (const r of doubts)
    console.log(`  ${r.path} (${((r.arrowShare ?? 0) * 100).toFixed(1)} % du dessin)`);
}
const failed = rows.filter((r) => r.state === "error").length;
console.log(
  `${converted.length} à l'encre, dont ${converted.filter((r) => (r.arrowShare ?? 0) >= ARROW_MIN).length} avec flèches ; ` +
    `${rows.filter((r) => r.state === "already").length} déjà faites, ${failed} refusée(s)` +
    (write ? ` — écrites, originaux dans ${ORIGINALS}/` : " — à sec (--ecrire pour écrire)"),
);
if (failed || missing.length) process.exit(1);
