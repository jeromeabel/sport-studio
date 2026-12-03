import { writeIndex } from "../node/source-add.ts";

try {
  const { erreurs } = await writeIndex(process.cwd());
  console.log("index : data/sources/INDEX.md");
  if (erreurs > 0) {
    console.log(`fiches invalides : ${erreurs}`);
    process.exit(1);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
