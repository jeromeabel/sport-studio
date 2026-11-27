import { relative, resolve } from "node:path";
import { checkStudio } from "../domain/studio";
import { loadStudioFiles } from "../node/load";
import { loadPropositions, loadSavoirErrors, PROPOSITIONS_DIR } from "../node/propositions";

const root = process.cwd();
const { studio } = checkStudio(await loadStudioFiles(root));
const all = await loadPropositions(root, studio);

const wanted = process.argv.slice(2).map((a) => relative(root, resolve(root, a)));
const lines: string[] = [];
let errorCount = 0;
let count = 0;

const targets = wanted.length === 0 ? all.map((n) => n.path) : wanted;
for (const path of targets) {
  if (!path.startsWith(`${PROPOSITIONS_DIR}/`)) {
    lines.push(`${path} : hors de ${PROPOSITIONS_DIR}/`);
    errorCount++;
    continue;
  }
  const note = all.find((n) => n.path === path);
  count++;
  if (!note) {
    lines.push(`${path} : introuvable`);
    errorCount++;
  } else if (note.errors.length === 0) {
    lines.push(`ok  ${path}`);
  } else {
    lines.push(...note.errors);
    errorCount += note.errors.length;
  }
}
const savoir = await loadSavoirErrors(root);
lines.push(...savoir);
errorCount += savoir.length;

for (const l of lines) console.log(l);
console.log(`${count} proposition(s), ${errorCount} erreur(s)`);
if (errorCount > 0) process.exit(1);
