import { z } from "zod";
import { NoteError, parseNote } from "./note.ts";
import { isWhitelistedUrl, whitelistKindOf, type WhitelistKind } from "./savoir-sources.ts";
import { formatZodError } from "./schema.ts";

export { SAVOIR_PARTS, type SavoirPart } from "./savoir-sources.ts";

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

const SOURCES_TITLE = /^## sources[ \t]*$/i;
const NEXT_TITLE = /^#{1,2} /;
const FENCE = /^\s*(```|~~~)/;

/**
 * Découpe le corps : la section `## Sources` (ou `null`) et le reste. Les titres dans un bloc de
 * code sont ignorés ; la section va jusqu'au titre `#` ou `##` suivant, ou la fin.
 */
function splitSources(body: string): { section: string | null; rest: string } {
  const lines = body.split("\n");
  let fence = false;
  let start = -1;
  let end = lines.length;
  for (const [i, line] of lines.entries()) {
    if (FENCE.test(line)) fence = !fence;
    if (fence) continue;
    if (start < 0 && SOURCES_TITLE.test(line)) start = i;
    else if (start >= 0 && NEXT_TITLE.test(line)) {
      end = i;
      break;
    }
  }
  if (start < 0) return { section: null, rest: body };
  return {
    section: lines.slice(start + 1, end).join("\n"),
    rest: [...lines.slice(0, start), ...lines.slice(end)].join("\n"),
  };
}

const count = (s: string, c: string) => s.split(c).length - 1;

/** Retire la ponctuation et les marques Markdown finales ; `)` gardée si elle ferme une `(` de l'URL. */
function trimUrl(url: string): string {
  let u = url;
  for (;;) {
    u = u.replace(/[.,;:!?*]+$/, "");
    if (!u.endsWith(")") || count(u, "(") >= count(u, ")")) return u;
    u = u.slice(0, -1);
  }
}

/** URL http(s) du texte (liens Markdown, nues, en gras ou en code), ponctuation finale retirée. */
export function extractUrls(text: string): string[] {
  return [...text.matchAll(/https?:\/\/[^\s<>[\]"'`]+/g)].map((m) => trimUrl(m[0]));
}

/** Forme comparable d'une URL : hôte en minuscules, sans `/` final. */
function normUrl(url: string): string {
  try {
    return new URL(url).href.replace(/\/$/, "");
  } catch {
    return url;
  }
}

/** Entrées numérotées `n.` de la section, chacune avec ses lignes de suite. */
function sourceEntries(section: string): Map<string, string> {
  const entries = new Map<string, string>();
  let current: string | null = null;
  for (const line of section.split("\n")) {
    const m = /^\s*(\d+)\.\s/.exec(line);
    if (m) {
      current = m[1];
      entries.set(current, line);
    } else if (current !== null) {
      entries.set(current, `${entries.get(current)}\n${line}`);
    }
  }
  return entries;
}

const isMedical = (path: string) => /(^|\/)medical\//.test(path);

/** Numéros des renvois `[n]` (pas les liens `[n](url)`). */
const refsIn = (text: string): string[] => [...text.matchAll(/\[(\d+)\](?!\()/g)].map((m) => m[1]);

const ORGANISME: readonly (WhitelistKind | null)[] = [
  "sante-publique",
  "societe-savante",
  "synthese",
];

/** Résumés PubMed : dits comme tels, jamais `haute`, jamais seuls derrière une règle médicale. */
function checkAbstracts(
  fm: SavoirFrontmatter,
  rest: string,
  entries: Map<string, string>,
  path: string,
): string[] {
  const errors: string[] = [];
  const kinds = new Map(
    [...entries].map(([n, text]) => [n, extractUrls(text).map(whitelistKindOf)]),
  );
  const isAbstract = (n: string) => kinds.get(n)?.includes("etude") ?? false;
  // Une entrée à deux adresses, organisme et PubMed, compte comme un résumé.
  const isOrganisme = (n: string) =>
    !isAbstract(n) && (kinds.get(n)?.some((k) => ORGANISME.includes(k)) ?? false);
  for (const [n, text] of entries) {
    if (isAbstract(n) && !/résumé seulement/i.test(text)) {
      errors.push(`## Sources : entrée ${n} PubMed sans « résumé seulement »`);
    }
  }
  if (whitelistKindOf(fm.source) === "etude" && fm.confiance === "haute") {
    errors.push("source PubMed : confiance « moyenne » ou « basse » attendue");
  }
  if (isMedical(path)) {
    for (const line of rest.split("\n")) {
      const refs = refsIn(line);
      if (refs.some(isOrganisme)) continue;
      for (const n of new Set(refs.filter(isAbstract))) {
        errors.push(`savoir médical : règle appuyée sur un résumé seul (renvoi [${n}])`);
      }
    }
  }
  return errors;
}

/** Contrôles propres aux notes `origine: web` (liste blanche, sources, renvois). */
function checkWebNote(fm: SavoirFrontmatter, body: string, path: string): string[] {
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
    if (!urls.map(normUrl).includes(normUrl(fm.source))) {
      errors.push("## Sources : source absente de la liste");
    }
  }
  for (const url of extractUrls(rest)) {
    if (!isWhitelistedUrl(url)) errors.push(`corps : URL hors liste blanche (${url})`);
  }
  const cited = new Set([fm.source, ...urls, ...extractUrls(rest)]);
  const communaute = [...cited].filter((url) => whitelistKindOf(url) === "communaute");
  if (communaute.length > 0 && fm.confiance !== "basse") {
    errors.push(`source communautaire : confiance « basse » attendue (${communaute.join(", ")})`);
  }
  if (isMedical(path)) {
    for (const url of cited) {
      if (whitelistKindOf(url) === "communaute") {
        errors.push(`savoir médical : source communautaire refusée (${url})`);
      }
    }
  }
  const entries = sourceEntries(section);
  if (urls.length > 0) {
    for (const [n, text] of entries) {
      if (extractUrls(text).length === 0) errors.push(`## Sources : entrée ${n} sans URL`);
    }
  }
  for (const n of new Set(refsIn(rest))) {
    if (!entries.has(n)) errors.push(`renvoi [${n}] sans entrée dans ## Sources`);
  }
  errors.push(...checkAbstracts(fm, rest, entries, path));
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
    return checkWebNote(r.data, body, path).map((e) => `${path} : ${e}`);
  } catch (e) {
    if (e instanceof NoteError) return [`${path} : ${e.message}`];
    throw e;
  }
}
