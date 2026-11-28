import { findLeaks } from "../domain/leaks.ts";
import { orphanImagesInRepo, stagedFiles } from "../node/staged.ts";

const cwd = process.cwd();
const leaks = [...findLeaks(stagedFiles(cwd)), ...orphanImagesInRepo(cwd)];
if (leaks.length > 0) {
  for (const leak of leaks) console.error(leak);
  console.error(`commit refusé : ${leaks.length} fuite(s)`);
  process.exit(1);
}
