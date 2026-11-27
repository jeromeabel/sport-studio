import { findLeaks, findOrphanImages, isCatalogueNote } from "../domain/leaks";
import { stagedFiles, trackedFiles } from "../node/staged";

const cwd = process.cwd();
const staged = stagedFiles(cwd);
const leaks = [
  ...findLeaks(staged),
  ...findOrphanImages(
    staged.map((f) => f.path),
    trackedFiles(cwd).filter((f) => isCatalogueNote(f.path)),
  ),
];
if (leaks.length > 0) {
  for (const leak of leaks) console.error(leak);
  console.error(`commit refusé : ${leaks.length} fuite(s)`);
  process.exit(1);
}
