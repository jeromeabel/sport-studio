import { relative, resolve } from "node:path";
import { coachCheckLines } from "../node/propositions.ts";

const root = process.cwd();
const wanted = process.argv.slice(2).map((a) => relative(root, resolve(root, a)));
const { lines, errorCount } = await coachCheckLines(root, wanted);

for (const l of lines) console.log(l);
if (errorCount > 0) process.exit(1);
