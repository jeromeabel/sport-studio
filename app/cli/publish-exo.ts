import { publishExercise } from "../node/publish";

const slug = process.argv[2];
if (!slug) {
  console.error("usage : pnpm exo:publish <slug>");
  process.exit(1);
}
try {
  await publishExercise(process.cwd(), slug);
  console.log(`catalogue/${slug}.md publié (retiré de data/catalogue/)`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  console.error("publication refusée, rien n'a bougé");
  process.exit(1);
}
