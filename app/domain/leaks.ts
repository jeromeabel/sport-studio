import { NoteError, parseNote } from "./note";
import { ExerciseFrontmatter, formatZodError } from "./schema";

export type TrackedFile = { path: string; content: string };

const isCatalogueNote = (path: string) => path.startsWith("catalogue/") && path.endsWith(".md");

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
  return [];
}

/** Garde anti-fuite : un message par fuite (chemin interdit, zip, note du catalogue non publique). */
export function findLeaks(files: TrackedFile[]): string[] {
  return files.flatMap((file) => {
    const { path } = file;
    if (path.startsWith("data/") || path.startsWith(".specs/")) {
      return [`${path} : chemin privé (data/ et .specs/ ne sont jamais commités)`];
    }
    if (path.endsWith(".zip")) return [`${path} : archive .zip interdite dans le dépôt`];
    return isCatalogueNote(path) ? checkCatalogueNote(file) : [];
  });
}
