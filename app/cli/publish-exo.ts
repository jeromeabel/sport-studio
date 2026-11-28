import { publishExercise } from "../node/publish.ts";

const slug = process.argv[2];
if (!slug) {
  console.error("usage : pnpm exo:publish <slug>");
  process.exit(1);
}
try {
  const published = await publishExercise(process.cwd(), slug);
  console.log(`catalogue/${slug}.md publié (retiré de data/catalogue/)`);
  if (published.dose !== undefined) console.log(`dose : ${JSON.stringify(published.dose)}`);
  if (published.doseNote !== undefined) console.log(`doseNote : ${published.doseNote}`);
  console.log(`--- corps publié ---\n${published.body}\n---`);
  console.log("Relire avant de commiter : ce texte devient public.");
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  console.error("publication refusée, rien n'a bougé");
  process.exit(1);
}
