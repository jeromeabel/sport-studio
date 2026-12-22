import { NoteError, parseNote } from "./note.ts";
import { ExerciseFrontmatter, formatZodError } from "./schema.ts";

export type TrackedFile = { path: string; content: string };

/** Chemins comparés sans tenir compte de la casse (systèmes de fichiers insensibles). */
export const isCatalogueNote = (path: string) => {
  const p = path.toLowerCase();
  return p.startsWith("catalogue/") && p.endsWith(".md");
};

/** Normalisation posix pure : retire `.` et `//`, résout `..` (un `..` sans parent est conservé). */
const normalizePosix = (path: string): string => {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === ".." && out.length > 0 && out[out.length - 1] !== "..") out.pop();
    else out.push(part);
  }
  return out.join("/");
};

/** Chemin d'une image de posture relatif au dépôt, normalisé, en minuscules. */
const resolveImage = (notePath: string, image: string) => {
  const dir = notePath.slice(0, notePath.lastIndexOf("/") + 1);
  return normalizePosix(`${dir}${image}`).toLowerCase();
};

function checkCatalogueNote({ path, content }: TrackedFile): string[] {
  let data: unknown;
  try {
    data = parseNote(content).data;
  } catch (e) {
    if (e instanceof NoteError) return [`${path} : ${e.message}`];
    throw e;
  }
  const parsed = ExerciseFrontmatter.safeParse(data);
  if (!parsed.success) return formatZodError(path, parsed.error);
  if (parsed.data.private) {
    return [
      `${path} : note \`private: true\` interdite dans catalogue/ (public) ; sa place est data/catalogue/`,
    ];
  }
  const inner = parsed.data.refs?.filter((r) => "vers" in r) ?? [];
  if (inner.length > 0) {
    return inner.map(
      (r) =>
        `${path} : référence « ${r.titre} » interne au studio ; une note publique ne garde que des liens web`,
    );
  }
  const escaping = parsed.data.postures.filter(
    (p) => !resolveImage(path, p.image).startsWith("catalogue/"),
  );
  return escaping.map(
    (p) =>
      `${path} : image « ${p.image} » sort de catalogue/ (public) ; une posture doit citer un PNG sous catalogue/`,
  );
}

/** Garde anti-fuite : un message par fuite (chemin interdit, zip, note du catalogue non publique). */
export function findLeaks(files: TrackedFile[]): string[] {
  return files.flatMap((file) => {
    const { path } = file;
    const lower = path.toLowerCase();
    if (lower.startsWith("data/") || lower.startsWith(".specs/")) {
      return [`${path} : chemin privé (data/ et .specs/ ne sont jamais commités)`];
    }
    if (lower.endsWith(".zip")) return [`${path} : archive .zip interdite dans le dépôt`];
    return isCatalogueNote(path) ? checkCatalogueNote(file) : [];
  });
}

/** Images citées par les postures d'une note (chemins relatifs au dépôt, en minuscules). */
function postureImages({ path, content }: TrackedFile): string[] {
  let data: unknown;
  try {
    data = parseNote(content).data;
  } catch (e) {
    if (e instanceof NoteError) return [];
    throw e;
  }
  const parsed = ExerciseFrontmatter.safeParse(data);
  if (!parsed.success) return [];
  return parsed.data.postures.map((p) => resolveImage(path, p.image));
}

/**
 * PNG orphelins : tout PNG indexé sous catalogue/ qu'aucune posture d'une note de catalogue/
 * (version de l'index) ne cite. Un tel fichier, déposé par le studio sans enregistrement ou
 * laissé par une posture retirée, ne doit pas partir dans le dépôt public.
 */
export function findOrphanImages(staged: string[], catalogueNotes: TrackedFile[]): string[] {
  const cited = new Set(catalogueNotes.flatMap(postureImages));
  return staged
    .filter((p) => {
      const lower = p.toLowerCase();
      return lower.startsWith("catalogue/") && lower.endsWith(".png") && !cited.has(lower);
    })
    .map(
      (p) =>
        `${p} : image citée par aucune posture d'une note de catalogue/ ; supprimez-la ou retirez-la de l'index (git rm --cached ${p})`,
    );
}
