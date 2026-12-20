import { catalogueFaults, labelsToReview } from "../domain/exercise-check.ts";
import { checkStudio } from "../domain/studio.ts";
import { loadStudioFiles } from "../node/load.ts";

const { studio, errors } = checkStudio(await loadStudioFiles(process.cwd()));
for (const e of errors) console.error(e);
const { lines, exercises } = catalogueFaults(studio);
for (const l of lines) console.log(l);
for (const l of labelsToReview(studio.seances, studio.exercises)) console.log(`à vérifier : ${l}`);
console.log(
  `${lines.length} défaut(s), ${exercises} exercice(s) à reprendre sur ${studio.exercises.length}`,
);
if (lines.length > 0 || errors.length > 0) process.exit(1);
