import { Document, isMap, isNode, isScalar, isSeq, parse, parseDocument, visit } from "yaml";

export class NoteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NoteError";
  }
}

/** Retire le BOM et normalise les fins de ligne (`\r\n` → `\n`). */
const normalize = (text: string): string => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");

const FRONTMATTER = /^---\n([\s\S]*?)^---[ \t]*(?:\n|$)/m;

/**
 * Sépare le frontmatter YAML du corps. Un frontmatter vide donne `{}` ; un YAML qui n'est pas
 * un objet (scalaire, liste) est refusé.
 */
export function parseNote(raw: string): { data: Record<string, unknown>; body: string } {
  const text = normalize(raw);
  const match = text.startsWith("---\n") ? FRONTMATTER.exec(text) : null;
  if (!match) throw new NoteError("bloc de frontmatter `---` absent en tête de la note");
  let data: unknown;
  try {
    data = parse(match[1]);
  } catch (e) {
    throw new NoteError(`YAML invalide : ${e instanceof Error ? e.message : String(e)}`);
  }
  if (data === null || data === undefined) data = {};
  if (typeof data !== "object" || Array.isArray(data)) {
    throw new NoteError("le frontmatter doit être un objet YAML (clé: valeur)");
  }
  return { data: data as Record<string, unknown>, body: text.slice(match[0].length) };
}

/** `---\n<yaml>---\n<corps>` ; maps de `dose` et items de `postures` en flow, le reste en bloc. */
export function serializeNote(data: object, body: string): string {
  const doc = new Document(data);
  visit(doc, {
    Pair(_, pair) {
      const key = isScalar(pair.key) ? pair.key.value : pair.key;
      if (key === "dose" && isMap(pair.value)) {
        pair.value.flow = true;
      } else if (key === "postures" && isSeq(pair.value)) {
        for (const item of pair.value.items) if (isMap(item)) item.flow = true;
      }
    },
  });
  return `---\n${doc.toString({ lineWidth: 0 })}---\n${body}`;
}

/**
 * Change quelques clés du frontmatter sans réécrire le reste : commentaires, ordre, corps, BOM et
 * fins de ligne gardés.
 */
export function editFrontmatter(raw: string, edit: (doc: Document) => void): string {
  const bom = raw.startsWith("\uFEFF") ? "\uFEFF" : "";
  const text = raw.slice(bom.length);
  const m = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*(?:\r?\n|$)/m.exec(text);
  if (!m || m.index !== 0)
    throw new NoteError("bloc de frontmatter `---` absent en tête de la note");
  const doc = parseDocument(m[1]!.replace(/\r\n?/g, "\n"));
  if (doc.errors.length > 0) throw new NoteError(`YAML invalide : ${doc.errors[0]!.message}`);
  edit(doc as Document);
  const yaml = doc.toString({ lineWidth: 0 });
  const start = m[0].indexOf("\n") + 1;
  const eol = m[0].slice(0, start).endsWith("\r\n") ? "\r\n" : "\n";
  return bom + text.slice(0, start) + yaml.replace(/\n/g, eol) + text.slice(start + m[1]!.length);
}

/** En-tête brut, `---` de fin compris ; vide si la note n'en a pas. */
export const rawHeader = (raw: string): string =>
  /^\uFEFF?---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m.exec(raw)?.[0] ?? "";

/** Liste `- ` en tête du corps (lignes vides initiales ignorées), puis le reste. */
export function splitCues(body: string): { cues: string[]; rest: string } {
  const lines = body.split("\n");
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  const cues: string[] = [];
  while (i < lines.length && /^-( |$)/.test(lines[i])) {
    const cue = lines[i].slice(1).trim();
    if (cue !== "") cues.push(cue);
    i++;
  }
  if (cues.length === 0) return { cues, rest: body };
  while (i < lines.length && lines[i].trim() === "") i++;
  return { cues, rest: lines.slice(i).join("\n") };
}

export function joinCues(cues: string[], rest: string): string {
  const list = cues.map((c) => `- ${c}\n`).join("");
  return cues.length > 0 && rest !== "" ? `${list}\n${rest}` : list + rest;
}

/**
 * Variantes : la liste qui suit le titre « Variantes et repères : » dans le reste de la note
 * (`splitCues(body).rest`). Toute autre liste est une note libre.
 */
export function variantsOf(rest: string): string[] {
  const lines = rest.split("\n");
  const at = lines.findIndex((l) => /^Variantes et repères\s*:\s*$/.test(l));
  return at < 0 ? [] : splitCues(lines.slice(at + 1).join("\n")).cues;
}

/** Vrai si le frontmatter porte des commentaires YAML (perdus à la réécriture). */
export function hasFrontmatterComments(raw: string): boolean {
  const text = normalize(raw);
  const match = text.startsWith("---\n") ? FRONTMATTER.exec(text) : null;
  if (!match) return false;
  const doc = parseDocument(match[1]);
  let found = Boolean(doc.comment || doc.commentBefore);
  visit(doc, (_, node) => {
    if (isNode(node) && (node.comment || node.commentBefore)) {
      found = true;
      return visit.BREAK;
    }
  });
  return found;
}
