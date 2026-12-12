import { ARROW_MIN, type Box, type Marks } from "../domain/posture-ink.ts";
import { encre, ORIGINALS } from "../node/postures-encre.ts";

const USAGE =
  "usage : pnpm postures:encre [<image.png> …] [--ecrire]\n" +
  "        pnpm postures:encre <image.png> [--fleche x,y,l,h …] [--efface x,y,l,h …] [--ecrire]";

function usage(): never {
  console.error(USAGE);
  process.exit(1);
}

function box(value: string | undefined): Box {
  const m = /^(\d+),(\d+),(\d+),(\d+)$/.exec(value ?? "");
  if (!m) usage();
  const [x, y, width, height] = m.slice(1).map(Number) as [number, number, number, number];
  return { x, y, width, height };
}

const args = process.argv.slice(2);
let write = false;
const only: string[] = [];
const arrows: Box[] = [];
const erase: Box[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === "--ecrire") write = true;
  else if (a === "--fleche") arrows.push(box(args[++i]));
  else if (a === "--efface") erase.push(box(args[++i]));
  else if (/^[a-z0-9-]+\.png$/.test(a)) only.push(a);
  else usage();
}
const marked = arrows.length > 0 || erase.length > 0;
if (marked && only.length !== 1) usage();
const marks: Marks | undefined = marked
  ? { erase, ...(arrows.length ? { arrows } : {}) }
  : undefined;

const rows = await encre(process.cwd(), write, only, marks);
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
