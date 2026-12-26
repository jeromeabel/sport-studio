/** Texte d'un avis recopié en Markdown, rendu en blocs simples ; les mots ne changent pas. */
export type AvisPart = { text: string; mark: boolean };
export type AvisBlock =
  { kind: "title" | "text"; parts: AvisPart[] } | { kind: "table"; rows: string[][] };

const inline = (line: string): string =>
  line
    .replace(/!\[\[(.*?)\]\]/g, "Pièce jointe : $1")
    .replace(/\[\[(.*?)\]\]/g, "$1")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\*\*|`/g, "")
    .replace(/^\s*>\s?/, "")
    .replace(/^\*(.*)\*$/, "$1");

/** Une phrase montrée est surlignée là où elle se trouve. */
function marked(line: string, quotes: readonly string[]): AvisPart[] {
  let parts: AvisPart[] = [{ text: line, mark: false }];
  for (const q of quotes)
    parts = parts.flatMap((p) => {
      const at = p.mark ? -1 : p.text.indexOf(q);
      if (at < 0) return [p];
      return [
        { text: p.text.slice(0, at), mark: false },
        { text: q, mark: true },
        { text: p.text.slice(at + q.length), mark: false },
      ].filter((x) => x.text);
    });
  return parts;
}

export function avisBlocks(text: string, quotes: readonly string[] = []): AvisBlock[] {
  const out: AvisBlock[] = [];
  let table: string[][] = [];
  const flush = () => {
    // Un compte rendu large se lit mieux couché : chaque colonne devient une ligne.
    const width = Math.max(0, ...table.map((r) => r.length));
    if (width)
      out.push({
        kind: "table",
        rows: Array.from({ length: width }, (_, i) => table.map((r) => r[i] ?? "")),
      });
    table = [];
  };
  for (const raw of text.split("\n")) {
    if (raw.trimStart().startsWith("|")) {
      if (!/^[\s|:-]+$/.test(raw))
        table.push(
          raw
            .trim()
            .split("|")
            .slice(1, -1)
            .map((c) => inline(c.trim())),
        );
      continue;
    }
    flush();
    const line = inline(raw);
    if (!line.trim() || /^\s*(-{3}|```)/.test(raw)) continue;
    const title = /^#{1,6}\s+(.*)$/.exec(line);
    out.push(
      title
        ? { kind: "title", parts: [{ text: title[1]!, mark: false }] }
        : { kind: "text", parts: marked(line.replace(/^\s*[-*] /, "• "), quotes) },
    );
  }
  flush();
  return out;
}
