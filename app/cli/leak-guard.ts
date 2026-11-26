import { findLeaks } from "../domain/leaks";
import { stagedFiles } from "../node/staged";

const leaks = findLeaks(stagedFiles(process.cwd()));
if (leaks.length > 0) {
  for (const leak of leaks) console.error(leak);
  console.error(`commit refusé : ${leaks.length} fuite(s)`);
  process.exit(1);
}
