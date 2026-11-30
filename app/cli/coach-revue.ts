import { localDate } from "../node/compile-disk.ts";
import { isIsoDate } from "../domain/revue.ts";
import { revueLines } from "../node/revue.ts";

const USAGE = "usage : pnpm coach:revue [semaine|mois] [AAAA-MM-JJ]";
const [kind = "semaine", date, ...rest] = process.argv.slice(2);
const now = new Date();

if ((kind !== "semaine" && kind !== "mois") || rest.length > 0) {
  console.error(USAGE);
  process.exit(1);
}
if (date !== undefined && !isIsoDate(date)) {
  console.error(`date invalide : ${date}\n${USAGE}`);
  process.exit(1);
}

const r = await revueLines(process.cwd(), kind, date ?? localDate(now), now);
if (!r.ok) {
  for (const e of r.errors) console.error(e);
  process.exit(1);
}
process.stdout.write(r.text);
