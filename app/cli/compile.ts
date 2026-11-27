import { compileToDisk } from "../node/compile-disk";

const result = await compileToDisk(process.cwd(), new Date());
if (!result.ok) {
  for (const e of result.errors) console.error(e);
  console.error(`compilation refusée : ${result.errors.length} erreur(s), aucun bundle écrit`);
  process.exit(1);
}
console.log(`${result.path} : ${result.count} fichiers`);
