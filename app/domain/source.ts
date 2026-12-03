import { z } from "zod";
import { parseNote, serializeNote } from "./note";

export const SOURCE_GENRES = ["video", "page", "pdf", "image"] as const;
export const SOURCE_ETATS = ["brute", "lue", "triee"] as const;

export type SourceGenre = (typeof SOURCE_GENRES)[number];
export type SourceEtat = (typeof SOURCE_ETATS)[number];

export class SourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceError";
  }
}

export const SourceFrontmatterSchema = z
  .object({
    id: z.string().min(1),
    genre: z.enum(SOURCE_GENRES),
    titre: z.string().min(1),
    url: z.string().min(1).optional(),
    origine_fichier: z.string().min(1).optional(),
    /** sha256 hex, images et PDF locaux. */
    empreinte: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional(),
    cle: z.string().min(1),
    sous_titres: z.enum(["fr", "en", "aucun"]).optional(),
    chaine: z.string().min(1).optional(),
    duree_s: z.number().nonnegative().optional(),
    ajoutee: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    etat: z.enum(SOURCE_ETATS),
  })
  .strict();

export type SourceFrontmatter = z.infer<typeof SourceFrontmatterSchema>;

const isUrl = (arg: string): boolean => /^https?:\/\//i.test(arg);

const toUrl = (arg: string): URL | null => {
  try {
    return new URL(arg);
  } catch {
    return null;
  }
};

const extension = (arg: string): string => {
  const url = isUrl(arg) ? toUrl(arg) : null;
  const path = url ? url.pathname : arg;
  const m = /\.([A-Za-z0-9]+)$/.exec(path);
  return m ? m[1].toLowerCase() : "";
};

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"]);

/** Id de vidéo YouTube (`watch?v=`, `youtu.be/`, `shorts/`), sinon `null`. */
const youtubeId = (arg: string): string | null => {
  const url = isUrl(arg) ? toUrl(arg) : null;
  if (!url || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;
  if (url.hostname.toLowerCase() === "youtu.be") return url.pathname.split("/")[1] || null;
  const shorts = /^\/shorts\/([^/]+)/.exec(url.pathname);
  if (shorts) return shorts[1];
  return url.searchParams.get("v");
};

export function detectGenre(arg: string): SourceGenre {
  if (youtubeId(arg)) return "video";
  const ext = extension(arg);
  if (ext === "pdf") return "pdf";
  if (isUrl(arg)) return "page";
  if (["png", "jpg", "jpeg", "webp", "avif"].includes(ext)) return "image";
  throw new SourceError(`genre inconnu : ${arg}`);
}

export function sourceKey(arg: string, empreinte?: string): string {
  const id = youtubeId(arg);
  if (id) return `youtube:${id}`;
  if (isUrl(arg)) {
    const url = toUrl(arg);
    if (!url) throw new SourceError(`URL invalide : ${arg}`);
    url.hash = "";
    for (const name of [...url.searchParams.keys()]) {
      if (name.toLowerCase().startsWith("utm_")) url.searchParams.delete(name);
    }
    return url.toString();
  }
  if (!empreinte) throw new SourceError(`empreinte requise pour un fichier local : ${arg}`);
  return `sha256:${empreinte}`;
}

const SLUG_MAX = 48;

/** Coupe à `SLUG_MAX` caractères, sur un tiret si un mot est entamé. */
const cutOnDash = (slug: string): string => {
  if (slug.length <= SLUG_MAX) return slug;
  const head = slug.slice(0, SLUG_MAX);
  if (slug[SLUG_MAX] === "-") return head;
  const dash = head.lastIndexOf("-");
  return dash > 0 ? head.slice(0, dash) : head;
};

export function slugId(titre: string, taken: ReadonlySet<string>): string {
  const slug = titre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const base = cutOnDash(slug) || "source";
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

const KEY_ORDER = [
  "id",
  "genre",
  "titre",
  "url",
  "origine_fichier",
  "empreinte",
  "cle",
  "sous_titres",
  "chaine",
  "duree_s",
  "ajoutee",
  "etat",
] as const;

export function renderSourceMd(fm: SourceFrontmatter): string {
  const data: Record<string, unknown> = {};
  for (const key of KEY_ORDER) if (fm[key] !== undefined) data[key] = fm[key];
  return serializeNote(data, "");
}

export function parseSourceMd(text: string): SourceFrontmatter {
  const { data } = parseNote(text);
  const result = SourceFrontmatterSchema.safeParse(data);
  if (!result.success) {
    const detail = result.error.issues
      .map((i) => `${i.path.join(".") || "source"} : ${i.message}`)
      .join(" ; ");
    throw new SourceError(`source invalide : ${detail}`);
  }
  return result.data;
}
