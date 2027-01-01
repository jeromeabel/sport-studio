import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseNote } from "../domain/note.ts";
import { savoirTitle } from "../domain/refs.ts";
import { SAVOIR_PARTS, SavoirFrontmatter, type SavoirPart } from "../domain/savoir.ts";
import { parseFiche } from "../domain/source-fiche.ts";
import { parseSourceMd } from "../domain/source.ts";

/** Savoir et sources, cherchés et lus dans la colonne « Références » du studio (lot 23). */
export type ReferenceKind = SavoirPart | "source";
export type Reference = {
  kind: ReferenceKind;
  id: string;
  titre: string;
  /** Petite ligne : d'où vient la note. */
  sub: string;
  /** Passage trouvé dans le texte, quand le titre ne dit rien de la recherche. */
  extrait?: string;
  url?: string;
  /** Exercices du catalogue reconnus dans la source. */
  exercices: string[];
};
export type ReferenceText = Reference & { body: string };

type Loaded = ReferenceText;

const none = (e: NodeJS.ErrnoException): never[] => {
  if (e.code === "ENOENT" || e.code === "ENOTDIR") return [];
  throw e;
};
const ID = /^[a-z0-9][a-z0-9-]*$/;
const GENRES = { video: "Vidéo", page: "Page web", pdf: "PDF", image: "Image" } as const;
const ORIGINES = { soignant: "Soignant", vault: "Mes notes", web: "Web" } as const;

async function loadSavoir(root: string, kind: SavoirPart, id: string): Promise<Loaded> {
  const text = await readFile(join(root, "data/savoir", kind, `${id}.md`), "utf8");
  const { data, body } = parseNote(text);
  const fm = SavoirFrontmatter.safeParse(data);
  const heading = /^#\s+(.+)$/m.exec(body)?.[1];
  return {
    kind,
    id,
    titre: heading ?? savoirTitle(id),
    sub: fm.success ? `${ORIGINES[fm.data.origine]} · confiance ${fm.data.confiance}` : "Savoir",
    exercices: [],
    body,
  };
}

/** Une image déposée sans titre porte son empreinte : on la nomme par ce qu'elle montre. */
const readableTitle = (titre: string, noms: readonly string[]): string =>
  !/^[0-9a-f]{16,}$/.test(titre)
    ? titre
    : noms.length === 0
      ? "Image sans titre"
      : `${noms.slice(0, 2).join(", ")}${noms.length > 2 ? ` et ${noms.length - 2} autres` : ""}`;

async function loadSource(root: string, id: string): Promise<Loaded> {
  const dir = join(root, "data/sources", id);
  const source = parseSourceMd(await readFile(join(dir, "source.md"), "utf8"));
  const text = await readFile(join(dir, "fiche.md"), "utf8").catch(() => null);
  let exercices: string[] = [];
  let names: string[] = [];
  let kept: { nom: string; slug?: string | undefined }[] = [];
  let body = "";
  if (text !== null) {
    try {
      kept = parseFiche(text).exercices.filter((e) => e.statut !== "refuse");
      exercices = [...new Set(kept.flatMap((e) => e.slug ?? []))];
      names = kept.filter((e) => !e.slug).map((e) => e.nom);
      body = parseNote(text).body;
    } catch {
      // Fiche illisible : la source se lit quand même ; `pnpm source:index` signale le défaut.
    }
  }
  const missing = names.length
    ? `\n\n## Repérés, pas au catalogue\n\n${names.map((n) => `- ${n}`).join("\n")}`
    : "";
  return {
    kind: "source",
    id,
    titre: readableTitle(
      source.titre,
      kept.map((e) => e.nom),
    ),
    sub: [GENRES[source.genre], source.chaine].filter(Boolean).join(" · "),
    ...(source.url ? { url: source.url } : {}),
    exercices,
    body: `${body.trim()}${missing}`.trim(),
  };
}

/** Note à lire ; `null` si elle n'existe pas ou si l'identifiant n'en est pas un. */
export async function readReference(
  root: string,
  kind: string,
  id: string,
): Promise<ReferenceText | null> {
  if (!ID.test(id)) return null;
  try {
    if (kind === "source") return await loadSource(root, id);
    const part = SAVOIR_PARTS.find((p) => p === kind);
    return part ? await loadSavoir(root, part, id) : null;
  } catch {
    return null;
  }
}

export const foldText = (s: string): string =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Phrase autour du premier mot trouvé, sans Markdown. */
export function excerpt(body: string, words: readonly string[]): string | undefined {
  for (const raw of body.split("\n")) {
    const line = raw
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/^[\s>#*|-]+|[*_`|]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!line) continue;
    const folded = foldText(line);
    const at = words.map((w) => folded.indexOf(w)).find((i) => i >= 0);
    if (at === undefined) continue;
    const from = Math.max(0, line.lastIndexOf(" ", Math.max(0, at - 50)));
    const cut = line.slice(from, from + 150).trim();
    return `${from > 0 ? "… " : ""}${cut}${from + 150 < line.length ? " …" : ""}`;
  }
  return undefined;
}

/** Tous les mots doivent s'y trouver ; un titre qui les porte tous passe devant. */
export function searchReferences(all: readonly ReferenceText[], query: string): Reference[] {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  const hits = all.flatMap((r) => {
    const title = foldText(r.titre);
    const text = `${title} ${foldText(r.body)} ${r.exercices.join(" ").replaceAll("-", " ")}`;
    if (!words.every((w) => text.includes(w))) return [];
    const inTitle = words.every((w) => title.includes(w));
    const { body, ...rest } = r;
    // Sans recherche, une note de savoir (nommée par son fichier) se présente par sa première phrase.
    const extrait =
      words.length === 0
        ? r.kind === "source"
          ? undefined
          : excerpt(body.replace(/^#.*$/gm, ""), [""])
        : inTitle
          ? undefined
          : excerpt(body, words);
    return [{ inTitle, ref: { ...rest, ...(extrait ? { extrait } : {}) } }];
  });
  return [...hits.filter((h) => h.inTitle), ...hits.filter((h) => !h.inTitle)].map((h) => h.ref);
}

/** Le savoir d'abord (relu, sourcé), puis les sources ; dossiers absents = rien. */
export async function loadReferences(root: string): Promise<ReferenceText[]> {
  const notes = async (kind: SavoirPart) =>
    (await readdir(join(root, "data/savoir", kind)).catch(none))
      .filter((n) => n.endsWith(".md"))
      .sort()
      .map((n) => readReference(root, kind, n.slice(0, -3)));
  const sources = (await readdir(join(root, "data/sources")).catch(none))
    .sort()
    .map((id) => readReference(root, "source", id));
  const savoir = await Promise.all(SAVOIR_PARTS.map(notes));
  const all = await Promise.all([...savoir.flat(), ...sources]);
  return all.filter((r) => r !== null);
}
