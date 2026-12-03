import { resolve } from "node:path";
import { addSource, defaultRun } from "../node/source-add.ts";

const argv = process.argv.slice(2);
const usage = 'usage : pnpm source:add <url|fichier|dossier> [--titre "…"] [--groupe]';

try {
  let titre: string | undefined;
  let groupe = false;
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--groupe") groupe = true;
    else if (argv[i] === "--titre") {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--") || next.trim() === "") {
        console.error(usage);
        process.exit(1);
      }
      titre = argv[++i];
    } else rest.push(argv[i]);
  }
  if (rest.length !== 1) {
    console.error(usage);
    process.exit(1);
  }
  // pnpm lance les scripts depuis la racine du dépôt : les chemins relatifs se lisent depuis où l'on a tapé.
  const arg = /^https?:\/\//i.test(rest[0])
    ? rest[0]
    : resolve(process.env.INIT_CWD ?? process.cwd(), rest[0]);
  const report = await addSource(
    process.cwd(),
    arg,
    { titre, groupe },
    {
      run: defaultRun,
      fetch,
      today: () => new Date().toLocaleDateString("sv-SE"),
    },
  );
  for (const id of report.ecrites) console.log(`écrite : data/sources/${id}`);
  for (const d of report.deja) console.log(`déjà là : data/sources/${d.id}`);
  for (const n of report.notes) console.log(`note : ${n}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  console.error("source refusée, rien d'écrit");
  process.exit(1);
}
