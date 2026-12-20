import { catalogueFaults } from "../domain/exercise-check.ts";
import { checkStudio } from "../domain/studio.ts";
import { compileToDisk } from "../node/compile-disk.ts";
import { loadStudioFiles } from "../node/load.ts";
import { loadSavoirErrors } from "../node/propositions.ts";

const result = await compileToDisk(process.cwd(), new Date());
if (!result.ok) {
  for (const e of result.errors) console.error(e);
  console.error(`compilation refusée : ${result.errors.length} erreur(s), aucun bundle écrit`);
  process.exit(1);
}
console.log(`${result.path} : ${result.count} fichiers`);
for (const w of result.warnings) console.error(`avertissement : ${w}`);
for (const e of await loadSavoirErrors(process.cwd())) console.error(`avertissement : ${e}`);
const { exercises } = catalogueFaults(checkStudio(await loadStudioFiles(process.cwd())).studio);
if (exercises > 0)
  console.error(`avertissement : ${exercises} exercices à reprendre (pnpm exo:check)`);
