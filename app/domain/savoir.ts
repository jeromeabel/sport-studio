import { z } from "zod";
import { NoteError, parseNote } from "./note";
import { isWhitelistedUrl } from "./savoir-sources";
import { formatZodError } from "./schema";

export const SavoirFrontmatter = z
  .object({
    origine: z.enum(["soignant", "vault", "web"]),
    source: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "format attendu : AAAA-MM-JJ"),
    confiance: z.enum(["haute", "moyenne", "basse"]),
    concerne: z.array(z.string()).default([]),
  })
  .strict();
export type SavoirFrontmatter = z.infer<typeof SavoirFrontmatter>;

const SOURCES_TITLE = /^## Sources[ \t]*$/;
const NEXT_TITLE = /^## /;

/** Découpe le corps : la section `## Sources` (ou `null`) et le reste. */
function splitSources(body: string): { section: string | null; rest: string } {
  const lines = body.split("\n");
  const start = lines.findIndex((l) => SOURCES_TITLE.test(l));
  if (start < 0) return { section: null, rest: body };
  const after = lines.slice(start + 1);
  const len = after.findIndex((l) => NEXT_TITLE.test(l));
  const end = len < 0 ? lines.length : start + 1 + len;
  return {
    section: lines.slice(start + 1, end).join("\n"),
    rest: [...lines.slice(0, start), ...lines.slice(end)].join("\n"),
  };
}

/** Texte sous `## Sources`, jusqu'au titre `## ` suivant ou la fin ; `null` si absent. */
export function sourcesSection(body: string): string | null {
  return splitSources(body).section;
}

/** URL http(s) du texte (liens Markdown ou nues), ponctuation finale `.,;:)` retirée. */
export function extractUrls(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s<>()[\]"']+/g)].map((m) =>
    m[0].replace(/[.,;:)]+$/, ""),
  );
}

/** Contrôles propres aux notes `origine: web` (liste blanche, sources, renvois). */
function checkWebNote(fm: SavoirFrontmatter, body: string): string[] {
  const errors: string[] = [];
  if (!isWhitelistedUrl(fm.source)) {
    errors.push(`source : URL hors liste blanche (${fm.source})`);
  }
  const { section, rest } = splitSources(body);
  if (section === null) return [...errors, "## Sources : section absente"];
  const urls = extractUrls(section);
  if (urls.length === 0) {
    errors.push("## Sources : aucune URL");
  } else {
    for (const url of urls) {
      if (!isWhitelistedUrl(url)) errors.push(`## Sources : URL hors liste blanche (${url})`);
    }
    if (!urls.includes(fm.source)) errors.push("## Sources : source absente de la liste");
  }
  for (const url of extractUrls(rest)) {
    if (!isWhitelistedUrl(url)) errors.push(`corps : URL hors liste blanche (${url})`);
  }
  const entries = new Set([...section.matchAll(/^\s*(\d+)\.\s/gm)].map((m) => m[1]));
  const refs = new Set([...rest.matchAll(/\[(\d+)\](?!\()/g)].map((m) => m[1]));
  for (const n of refs) {
    if (!entries.has(n)) errors.push(`renvoi [${n}] sans entrée dans ## Sources`);
  }
  return errors;
}

/**
 * Erreurs d'une note de `data/savoir/` ; `[]` si valide. Format pour toutes ; pour `origine: web`,
 * en plus : liste blanche, section `## Sources`, renvois `[n]`.
 */
export function checkSavoirNote(path: string, text: string): string[] {
  try {
    const { data, body } = parseNote(text);
    const r = SavoirFrontmatter.safeParse(data);
    if (!r.success) return formatZodError(path, r.error);
    if (r.data.origine !== "web") return [];
    return checkWebNote(r.data, body).map((e) => `${path} : ${e}`);
  } catch (e) {
    if (e instanceof NoteError) return [`${path} : ${e.message}`];
    throw e;
  }
}
