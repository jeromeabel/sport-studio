import { execFileSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { reprise } from "../node/postures-reprise.ts";

const write = process.argv.includes("--ecrire");
const root = process.cwd();

/** Sortie de git dans `dir`, ou `null` si git échoue. */
function git(dir: string, args: string[]): string | null {
  try {
    return execFileSync("git", ["-C", dir, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

/** Refus d'écrire sans retour arrière : `data/` doit être son propre dépôt, et les deux dossiers propres. */
function guard(): string | null {
  const data = join(root, "data");
  const top = git(data, ["rev-parse", "--show-toplevel"]);
  if (!existsSync(data) || top === null || realpathSync(top.trim()) !== realpathSync(data))
    return "data/ n'est pas un dépôt git : rien d'écrit (pas de retour arrière possible)";
  const priv = git(data, ["status", "--porcelain", "--", "catalogue"]);
  if (priv === null || priv.trim())
    return "data/catalogue/ a des modifications non commitées : commiter d'abord, rien d'écrit";
  const pub = git(root, ["status", "--porcelain", "--", "catalogue"]);
  if (pub === null || pub.trim())
    return "catalogue/ a des modifications non commitées : commiter d'abord, rien d'écrit";
  return null;
}

if (write) {
  const refused = guard();
  if (refused) {
    console.error(refused);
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
