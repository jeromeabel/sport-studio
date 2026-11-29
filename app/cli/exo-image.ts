import { resolve } from "node:path";
import { ImageError } from "../domain/posture-bg.ts";
import { exoImage } from "../node/exo-image.ts";

const args = process.argv.slice(2);
const colourFlag = args.indexOf("--couleur");
const couleur = colourFlag !== -1;
if (couleur) args.splice(colourFlag, 1);
const flag = args.indexOf("--posture");
let posture: number | undefined;
if (flag !== -1) {
  posture = Number(args[flag + 1]);
  args.splice(flag, 2);
}
const [src, slug] = args;
if (!src || !slug) {
  console.error("usage : pnpm exo:image <png> <slug> [--posture <n>] [--couleur]");
  process.exit(1);
}
try {
  const r = await exoImage(process.cwd(), resolve(src), slug, posture, { couleur });
  console.log(
    `${r.path} écrite (${r.width}×${r.height}, ${Math.round(r.bytes / 1024)} Ko)${r.replaced ? " — remplacée" : ""}`,
  );
  for (const n of r.notes) console.log(`note : ${n}`);
} catch (e) {
  const code = (e as NodeJS.ErrnoException)?.code;
  if (e instanceof ImageError) console.error(e.message);
  else if (code === "ENOENT") console.error(`fichier introuvable : ${src}`);
  else if (code === "EISDIR" || code === "EACCES") console.error(`fichier illisible : ${src}`);
  else throw e;
  console.error("image refusée, rien d'écrit");
  process.exit(1);
}
