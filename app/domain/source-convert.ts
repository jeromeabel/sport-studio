/** Conversions pures pour `source:add` : sous-titres VTT, HTML, sortie `showinfo` de ffmpeg. */

const PARAGRAPH_S = 30;

const pad2 = (n: number): string => String(n).padStart(2, "0");

/** `mm:ss`, ou `h:mm:ss` au-delà d'une heure. */
const stamp = (seconds: number): string => {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s % 60)}` : `${pad2(m)}:${pad2(s % 60)}`;
};

const TIMING = /^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{3})\s+-->/;

const startSeconds = (line: string): number | null => {
  const m = TIMING.exec(line.trim());
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
};

type Cue = { start: number; lines: string[] };

const parseCues = (vtt: string): Cue[] => {
  const cues: Cue[] = [];
  let current: Cue | null = null;
  for (const raw of vtt.replace(/\r/g, "").split("\n")) {
    const start = startSeconds(raw);
    if (start !== null) {
      current = { start, lines: [] };
      cues.push(current);
    } else if (raw.trim() === "") {
      current = null;
    } else if (current) {
      const text = raw
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (text) current.lines.push(text);
    }
  }
  return cues;
};

/** Sous-titres VTT → paragraphes d'environ 30 s, chacun préfixé `**[mm:ss]**`. */
export function vttToMarkdown(vtt: string): string {
  const paragraphs: { start: number; lines: string[] }[] = [];
  let previous = new Set<string>();
  for (const cue of parseCues(vtt)) {
    // Les sous-titres automatiques répètent la ligne précédente dans le cue suivant.
    const fresh = cue.lines.filter((l) => !previous.has(l));
    previous = new Set(cue.lines);
    if (fresh.length === 0) continue;
    let para = paragraphs.at(-1);
    if (!para || cue.start >= para.start + PARAGRAPH_S) {
      para = { start: cue.start, lines: [] };
      paragraphs.push(para);
    }
    para.lines.push(...fresh);
  }
  return paragraphs.map((p) => `**[${stamp(p.start)}]** ${p.lines.join(" ")}`).join("\n\n");
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  euml: "ë",
  agrave: "à",
  acirc: "â",
  auml: "ä",
  ccedil: "ç",
  icirc: "î",
  iuml: "ï",
  ocirc: "ô",
  ouml: "ö",
  ugrave: "ù",
  ucirc: "û",
  uuml: "ü",
  oelig: "œ",
  Eacute: "É",
  Egrave: "È",
  Agrave: "À",
  Ccedil: "Ç",
  deg: "°",
  times: "×",
  euro: "€",
};

const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1].toLowerCase() === "x" ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    return NAMED_ENTITIES[body] ?? whole;
  });

const stripTags = (html: string): string => html.replace(/<[^>]*>/g, "");

const REMOVED = "script|style|noscript|nav|header|footer|aside|form";

const firstMatch = (html: string, tag: string): string | null =>
  new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(html)?.[1] ?? null;

const cleanInline = (html: string): string =>
  decodeEntities(stripTags(html)).replace(/\s+/g, " ").trim();

const imageUrls = (html: string, baseUrl: string): string[] => {
  const out: string[] = [];
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const src =
      /\bdata-src\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] ??
      /\bsrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!src || /^data:/i.test(src.trim())) continue;
    let abs: URL;
    try {
      abs = new URL(decodeEntities(src.trim()), baseUrl);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(abs.protocol) || /\.svg$/i.test(abs.pathname)) continue;
    if (!out.includes(abs.toString())) out.push(abs.toString());
  }
  return out;
};

export function htmlToText(
  html: string,
  baseUrl: string,
): { titre: string; texte: string; images: string[] } {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(new RegExp(`<(${REMOVED})\\b[^>]*>[\\s\\S]*?</\\1>`, "gi"), "");
  const content =
    firstMatch(cleaned, "article") ??
    firstMatch(cleaned, "main") ??
    firstMatch(cleaned, "body") ??
    cleaned;

  const h1 = firstMatch(content, "h1");
  const title = firstMatch(cleaned, "title");
  const titre =
    (h1 && cleanInline(h1)) || (title && cleanInline(title)) || new URL(baseUrl).hostname;

  const texte = decodeEntities(
    stripTags(
      content
        .replace(
          /<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi,
          (_m, n: string, inner: string) =>
            `\n\n${"#".repeat(Number(n))} ${inner.replace(/\s+/g, " ").trim()}\n\n`,
        )
        .replace(/<li\b[^>]*>/gi, "\n- ")
        .replace(/<\/(?:p|div|ul|ol|table|tr|section|blockquote)>|<br\s*\/?>|<p\b[^>]*>/gi, "\n\n"),
    ),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { titre, texte, images: imageUrls(content, baseUrl) };
}

/** Instants (secondes) des images détectées, lus dans la sortie `showinfo` de ffmpeg. */
export function parseSceneTimes(stderr: string): number[] {
  return [...stderr.matchAll(/pts_time:(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
}
