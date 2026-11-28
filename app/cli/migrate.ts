import { execFileSync } from "node:child_process";
import { access, copyFile, mkdir, readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkStudio } from "../domain/studio.ts";
import { newStepId } from "../domain/ids.ts";
import { migrateVault, parseVaultExport } from "../migrate/migrate.ts";
import { loadStudioFiles } from "../node/load.ts";
import { writeFileAtomic } from "../node/write.ts";

function fail(errors: string[]): never {
  for (const e of errors) console.error(e);
  console.error("migration refusée : rien n'a été écrit");
  process.exit(1);
}

const localDate = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n, i) => String(n).padStart(i === 0 ? 4 : 2, "0"))
    .join("-");

const mondayOf = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

const notesIn = async (root: string, folder: string) =>
  (await readdir(join(root, folder)).catch(() => []))
    .filter((n) => n.endsWith(".md"))
    .map((n) => `${folder}/${n}`);

const args = process.argv.slice(2);
const startAt = args.indexOf("--start");
const start = startAt >= 0 ? args[startAt + 1] : localDate(mondayOf(new Date()));
const positional = args.filter((_, i) => startAt < 0 || (i !== startAt && i !== startAt + 1));
if (positional.length !== 1 || start === undefined) {
  fail(["usage : pnpm migrate <dossier-sport> [--start AAAA-MM-JJ]"]);
}
const vault = positional[0]!;
const root = process.cwd();

const existing = [
  ...(await notesIn(root, "data/catalogue")),
  ...(await notesIn(root, "data/seances")),
];
if (existing.length > 0) {
  fail([`notes déjà présentes, migration déjà faite ? ${existing.join(", ")}`]);
}

const script = join(dirname(fileURLToPath(import.meta.url)), "../migrate/export_vault.py");
let json: unknown;
try {
  json = JSON.parse(
    execFileSync("python3", ["-I", script, vault], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"],
    }),
  );
} catch (e) {
  fail([`export du vault : ${e instanceof Error ? e.message : String(e)}`]);
}
const parsed = parseVaultExport(json);
if (!parsed.ok) fail(parsed.errors);
const vaultExport = parsed.value;

const notes = migrateVault(vaultExport, {
  start,
  today: localDate(new Date()),
  newId: () => newStepId(),
});

// Contrôle avant écriture (images supposées présentes : vérifiées après la copie).
const images = new Set(vaultExport.exos.map((e) => `data/catalogue/${e.slug}.png`));
const before = checkStudio({
  notes: notes.map((n) => ({ path: n.path, text: n.content })),
  images,
});
if (before.errors.length > 0) fail(before.errors);
const taken: string[] = [];
for (const n of notes) if (await exists(join(root, n.path))) taken.push(n.path);
if (taken.length > 0) fail([`fichiers déjà présents : ${taken.join(", ")}`]);

for (const n of notes) {
  await mkdir(dirname(join(root, n.path)), { recursive: true });
  await writeFileAtomic(join(root, n.path), new TextEncoder().encode(n.content));
}
for (const e of vaultExport.exos) {
  const source = join(vault, "art", `${e.slug}.png`);
  if (await exists(source)) await copyFile(source, join(root, "data/catalogue", `${e.slug}.png`));
}

const after = checkStudio(await loadStudioFiles(root));
for (const e of after.errors) console.error(e);
const steps = before.studio.seances.flatMap((s) => s.phases.flatMap((p) => p.steps));
console.log(
  `${before.studio.exercises.length} exercices, ${before.studio.seances.length} séances, ` +
    `${steps.filter((s) => s.dose === undefined).length} étapes sans dose (sur ${steps.length})`,
);
if (after.errors.length > 0) process.exit(1);
