import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const REPLACED = "data/archives/postures-remplacees";
const ORIGINALS = "data/archives/postures-couleur";

/**
 * Avant de remplacer une posture : copie l'image en place et son original en couleur dans
 * `postures-remplacees/`. La première copie du jour est gardée (les essais suivants n'écrasent rien).
 */
export function archiveReplaced(root: string, image: string, day: string): string[] {
  const current = [join("data/catalogue", image), join("catalogue", image)].find((p) =>
    existsSync(join(root, p)),
  );
  const name = image.replace(/\.png$/, `-${day}`);
  const copies: [string, string][] = [[join(ORIGINALS, image), `${name}-couleur.png`]];
  if (current) copies.unshift([current, `${name}.png`]);
  const written: string[] = [];
  for (const [from, to] of copies) {
    const target = join(REPLACED, to);
    if (!existsSync(join(root, from)) || existsSync(join(root, target))) continue;
    mkdirSync(join(root, REPLACED), { recursive: true });
    copyFileSync(join(root, from), join(root, target));
    written.push(target);
  }
  return written;
}
