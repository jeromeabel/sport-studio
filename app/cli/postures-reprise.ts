import { execFileSync } from "node:child_process";
import { reprise } from "../node/postures-reprise.ts";

const write = process.argv.includes("--ecrire");
const root = process.cwd();

if (write) {
  let dirty: string;
  try {
    dirty = execFileSync("git", ["-C", "data", "status", "--porcelain", "--", "catalogue"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    console.error("data/ n'est pas un dépôt git : rien d'écrit (pas de retour arrière possible)");
    process.exit(1);
  }
  if (dirty.trim()) {
    console.error(
      "data/catalogue/ a des modifications non commitées : commiter d'abord, rien d'écrit",
    );
    process.exit(1);
  }
}

const rows = await reprise(root, write);
const ko = (n: number) => Math.round(n / 1024);
let before = 0;
let after = 0;
for (const r of rows) {
  before += r.before;
  if (r.error) {
    after += r.before;
    console.log(`REFUS  ${r.path} : ${r.error}`);
    continue;
  }
  after += r.after ?? 0;
  const notes = r.notes.length ? ` — ${r.notes.join(" ; ")}` : "";
  console.log(`ok     ${r.path} (${ko(r.before)} → ${ko(r.after ?? 0)} Ko)${notes}`);
}
const failed = rows.filter((r) => r.error).length;
console.log(
  `${rows.length} images, ${failed} refusée(s), ${ko(before)} → ${ko(after)} Ko` +
    (write ? " — écrites" : " — à sec (--ecrire pour écrire)"),
);
if (failed) process.exit(1);
