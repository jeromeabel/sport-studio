import { execFileSync } from "node:child_process";
import { findLeaks, type TrackedFile } from "../domain/leaks";

const git = (args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

const paths = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"])
  .split("\0")
  .filter(Boolean);

const files: TrackedFile[] = paths.map((path) => ({
  path,
  content: path.startsWith("catalogue/") && path.endsWith(".md") ? git(["show", `:${path}`]) : "",
}));

const leaks = findLeaks(files);
if (leaks.length > 0) {
  for (const leak of leaks) console.error(leak);
  console.error(`commit refusé : ${leaks.length} fuite(s)`);
  process.exit(1);
}
