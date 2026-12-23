import { NoteError } from "./note.ts";

/**
 * Notes de texte du profil, lues et écrites par parties. Une partie = un titre et ce qui suit,
 * jusqu'au titre suivant. Tout ce qui est hors de la partie visée est gardé à l'octet près.
 */
export type Part = { title: string; level: number; start: number; end: number };

const FRONTMATTER = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?^---[ \t]*(?:\r?\n|$)/m;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

const bodyStart = (text: string): number => {
  const m = FRONTMATTER.exec(text);
  if (m && m.index === 0) return m[0].length;
  return text.startsWith("\uFEFF") ? 1 : 0;
};

const eolOf = (text: string): string => (/\r\n/.test(text) ? "\r\n" : "\n");
const toLf = (text: string): string => text.replace(/\r\n?/g, "\n");
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();
/** Lignes vides de fin (et le dernier retour à la ligne). */
const tail = (text: string): string => /\s*$/.exec(text)![0];

/** Suit les blocs de code : `true` tant que la ligne est dedans (bornes comprises). */
function fences(): (line: string) => boolean {
  let open: string | null = null;
  return (line) => {
    const m = FENCE.exec(line);
    if (open === null) {
      if (!m || (m[1]!.startsWith("`") && m[2]!.includes("`"))) return false;
      open = m[1]!;
      return true;
    }
    if (m && m[1]![0] === open[0] && m[1]!.length >= open.length && m[2]!.trim() === "")
      open = null;
    return true;
  };
}

export function splitParts(text: string): Part[] {
  const parts: Part[] = [];
  const inCode = fences();
  const from = bodyStart(text);
  let at = from;
  let start = from;
  let current: { title: string; level: number } = { title: "", level: 0 };
  const close = (end: number) => {
    const blank = text.slice(start, end).trim() === "";
    if (current.level > 0 || !blank) parts.push({ ...current, start, end });
  };
  for (const raw of text.slice(from).split(/(?<=\n)/)) {
    const line = raw.replace(/\r?\n$/, "");
    const m = inCode(line) ? null : HEADING.exec(line);
    if (m) {
      close(at);
      // Lignes vides avant le premier titre : elles restent hors des parties.
      start = at;
      current = { title: (m[2] ?? "").trim(), level: m[1]!.length };
    }
    at += raw.length;
  }
  close(text.length);
  return parts;
}

function partAt(text: string, index: number): Part {
  const part = splitParts(text)[index];
  if (!part) throw new NoteError("partie introuvable");
  return part;
}

/** Texte d'une partie tel qu'on le modifie : fins de ligne simples, sans lignes vides de fin. */
export function partText(text: string, index: number): string {
  const p = partAt(text, index);
  return toLf(text.slice(p.start, p.end)).trimEnd();
}

/** Remplace une partie ; un texte vide la retire. */
export function replacePart(text: string, index: number, next: string): string {
  const p = partAt(text, index);
  const old = text.slice(p.start, p.end);
  const clean = toLf(next).trimEnd();
  const own = clean === "" ? "" : clean.replace(/\n/g, eolOf(text)) + tail(old);
  const out = text.slice(0, p.start) + own + text.slice(p.end);
  const after = splitParts(text).slice(index + 1);
  const kept = splitParts(out).slice(after.length > 0 ? -after.length : Infinity);
  if (after.some((a, i) => a.title !== kept[i]?.title || a.level !== kept[i]?.level)) {
    throw new NoteError("un bloc de code n'est pas fermé : il avalerait la suite de la note");
  }
  return out;
}

/** Ajoute une partie de niveau 2 à la fin. */
export function addPart(text: string, title: string, body: string): string {
  const name = oneLine(title);
  if (name === "") throw new NoteError("titre vide");
  const eol = eolOf(text);
  const content = toLf(body).trim();
  const part = `## ${name}\n${content === "" ? "" : `\n${content}\n`}`.replace(/\n/g, eol);
  if (text.slice(bodyStart(text)).trim() === "") return text + part;
  const missing = Math.max(0, 2 - (tail(text).match(/\n/g)?.length ?? 0));
  return text + eol.repeat(missing) + part;
}

/** `- AAAA-MM-JJ : texte` à la fin d'une partie. */
export function addDatedLine(text: string, index: number, date: string, line: string): string {
  const content = oneLine(line);
  if (content === "") throw new NoteError("ligne vide");
  const p = partAt(text, index);
  const eol = eolOf(text);
  const old = text.slice(p.start, p.end);
  const end = tail(old);
  const kept = old.slice(0, old.length - end.length);
  const lines = kept.split(/\r?\n/);
  const last = lines.findLastIndex((l) => !/^\s/.test(l));
  const inList = /^[-*+] /.test(lines[last] ?? "");
  const added = `${kept}${eol}${inList ? "" : eol}- ${date} : ${content}`;
  return text.slice(0, p.start) + added + end + text.slice(p.end);
}

// --- Rendu : un arbre de texte, jamais de HTML ------------------------------------------------

export type Inline =
  | { type: "text" | "strong" | "em" | "code"; text: string }
  | { type: "link"; text: string; href: string };
export type Block =
  | { type: "heading"; level: number; inlines: Inline[] }
  | { type: "paragraph" | "quote"; inlines: Inline[] }
  | { type: "list"; ordered: boolean; items: { depth: number; inlines: Inline[] }[] }
  | { type: "code"; text: string }
  | { type: "table"; head: Inline[][]; rows: Inline[][][] }
  | { type: "rule" };

const INLINE =
  /`([^`]+)`|\*\*(.+?)\*\*|(?<![\p{L}\p{N}*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\p{L}\p{N}*])|\[\[(?:[^\]|]*\|)?([^\]|]+)\]\]|(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gu;

function inlines(text: string): Inline[] {
  const out: Inline[] = [];
  const push = (i: Inline) => {
    const last = out.at(-1);
    if (i.type === "text" && i.text === "") return;
    if (i.type === "text" && last?.type === "text") last.text += i.text;
    else out.push(i);
  };
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    push({ type: "text", text: text.slice(at, m.index) });
    if (m[1] !== undefined) push({ type: "code", text: m[1] });
    else if (m[2] !== undefined) push({ type: "strong", text: m[2] });
    else if (m[3] !== undefined) push({ type: "em", text: m[3] });
    else if (m[4] !== undefined) push({ type: "text", text: m[4] });
    else push({ type: "link", text: m[5]!, href: m[6]! });
    at = m.index + m[0].length;
  }
  push({ type: "text", text: text.slice(at) });
  return out;
}

const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const ITEM = /^(\s*)(?:([-*+])|\d+[.)])\s+(.*)$/;
const NESTED_FENCE = /^([ \t]+)(`{3,}|~{3,})[^`]*$/;
const ROW = /^\s*\|(.*?)\|?\s*$/;
const SEPARATOR = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

const cells = (line: string): Inline[][] =>
  ROW.exec(line)![1]!
    .split(/(?<!\\)\|(?![^[]*\]\])/)
    .map((c) => inlines(c.trim().replaceAll("\\|", "|")));

export function renderNote(md: string): Block[] {
  const lines = toLf(md.slice(bodyStart(md))).split("\n");
  const blocks: Block[] = [];
  const inCode = fences();
  /** Bloc ouvert dont les lignes suivantes prolongent le texte. */
  let open: {
    kind: "paragraph" | "quote" | "item";
    text: string;
    set: (i: Inline[]) => void;
  } | null = null;
  const flush = () => {
    open?.set(inlines(open.text));
    open = null;
  };
  const begin = (kind: "paragraph" | "quote", text: string) => {
    flush();
    const block: Block = { type: kind, inlines: [] };
    blocks.push(block);
    open = { kind, text, set: (i) => (block.inlines = i) };
  };
  const extend = (text: string) => {
    open!.text = `${open!.text} ${text.trim()}`.trim();
  };

  for (let n = 0; n < lines.length; n++) {
    const line = lines[n]!;
    // Bloc de code en retrait sous une puce : gardé ligne à ligne, sans son retrait.
    const nested = blocks.at(-1)?.type === "list" ? NESTED_FENCE.exec(line) : null;
    const end = nested
      ? lines.findIndex((l, i) => i > n && l.trim().startsWith(nested[2]!) && !/[^`~\s]/.test(l))
      : -1;
    if (nested && end > n) {
      flush();
      const own = lines.slice(n + 1, end);
      const cut = nested[1]!.length;
      const text = own.map((l) => (l.slice(0, cut).trim() === "" ? l.slice(cut) : l)).join("\n");
      blocks.push({ type: "code", text });
      n = end;
      continue;
    }
    if (inCode(line)) {
      flush();
      // La ligne d'ouverture et la borne de fin n'entrent pas dans le texte.
      const own: string[] = [];
      while (n + 1 < lines.length && inCode(lines[n + 1]!)) own.push(lines[++n]!);
      if (own.length > 0 && FENCE.test(own.at(-1)!)) own.pop();
      blocks.push({ type: "code", text: own.join("\n") });
      continue;
    }
    if (line.trim() === "") {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: "heading",
        level: heading[1]!.length,
        inlines: inlines((heading[2] ?? "").trim()),
      });
      continue;
    }
    if (RULE.test(line)) {
      flush();
      blocks.push({ type: "rule" });
      continue;
    }
    if (ROW.test(line) && SEPARATOR.test(lines[n + 1] ?? "")) {
      flush();
      const head = cells(line);
      const rows: Inline[][][] = [];
      for (n += 1; ROW.test(lines[n + 1] ?? ""); n++) {
        const row = cells(lines[n + 1]!);
        rows.push(head.map((_, i) => row[i] ?? []));
      }
      blocks.push({ type: "table", head, rows });
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      flush();
      const ordered = item[2] === undefined;
      const depth = Math.min(3, Math.floor(item[1]!.replace(/\t/g, "  ").length / 2));
      const last = blocks.at(-1);
      const list: Block & { type: "list" } =
        last?.type === "list" && (last.ordered === ordered || depth > 0)
          ? last
          : { type: "list", ordered, items: [] };
      if (list !== last) blocks.push(list);
      const entry = { depth, inlines: [] as Inline[] };
      list.items.push(entry);
      open = { kind: "item", text: item[3]!, set: (i) => (entry.inlines = i) };
      continue;
    }
    const quote = /^ {0,3}> ?(.*)$/.exec(line);
    if (quote) {
      if (quote[1]!.trim() === "") flush();
      else if ((open as { kind: string } | null)?.kind === "quote") extend(quote[1]!);
      else begin("quote", quote[1]!.trim());
      continue;
    }
    if (open) extend(line);
    else begin("paragraph", line.trim());
  }
  flush();
  return blocks;
}

const inlineText = (list: readonly Inline[]): string => list.map((i) => i.text).join("");

/** Une note sur une ligne, sans signe Markdown : pour un aperçu ou une infobulle. */
export function plainNote(md: string): string {
  return renderNote(md)
    .flatMap((b): string[] => {
      if (b.type === "rule") return [];
      if (b.type === "code") return [b.text];
      if (b.type === "list") return b.items.map((i) => inlineText(i.inlines));
      if (b.type === "table") return [b.head, ...b.rows].map((r) => r.map(inlineText).join(" "));
      return [inlineText(b.inlines)];
    })
    .map((t) => t.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" · ");
}
