import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { promisify } from "node:util";
import {
  detectGenre,
  parseSourceMd,
  renderSourceMd,
  slugId,
  SourceError,
  sourceKey,
  type SourceFrontmatter,
} from "../domain/source.ts";

export type Run = (
  cmd: string,
  args: string[],
  opts?: { cwd?: string },
) => Promise<{ stdout: string; stderr: string }>;

export type SourceDeps = { run: Run; fetch: typeof fetch; today: () => string };

export type AddReport = {
  ecrites: string[];
  deja: { arg: string; id: string }[];
  notes: string[];
};

const execFileAsync = promisify(execFile);

/** Lance une commande ; rejette si le code de sortie n'est pas 0. */
export const defaultRun: Run = async (cmd, args, opts) => {
  const { stdout, stderr } = await execFileAsync(cmd, args, {
    cwd: opts?.cwd,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { stdout: String(stdout), stderr: String(stderr) };
};

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif"]);
const sha256 = (data: Uint8Array | string): string =>
  createHash("sha256").update(data).digest("hex");

export const sourcesDir = (root: string): string => join(root, "data", "sources");

/** Lit les `source.md` de `data/sources` (ignore `.tmp-*`, `INDEX.md` et tout ce qui n'est pas un dossier). */
export async function listSources(root: string): Promise<SourceFrontmatter[]> {
  const dir = sourcesDir(root);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out: SourceFrontmatter[] = [];
  for (const name of names.sort()) {
    if (name.startsWith(".tmp-") || name === "INDEX.md") continue;
    let text: string;
    try {
      text = await readFile(join(dir, name, "source.md"), "utf8");
    } catch {
      continue;
    }
    out.push(parseSourceMd(text));
  }
  return out;
}

type Pending = { tmp: string; final: string };

/** État partagé d'un appel : ids pris, clés vues, dossiers temporaires à valider. */
type Ctx = {
  root: string;
  deps: SourceDeps;
  taken: Set<string>;
  keys: Map<string, string>;
  pending: Pending[];
  report: AddReport;
};

const isUrl = (arg: string): boolean => /^https?:\/\//i.test(arg);
const noExt = (name: string): string => name.slice(0, name.length - extname(name).length);

const urlTitle = (arg: string): string => {
  const last = new URL(arg).pathname.split("/").filter(Boolean).pop() ?? "";
  let decoded = last;
  try {
    decoded = decodeURIComponent(last);
  } catch {
    // garde le segment tel quel
  }
  return decoded.replace(/\.pdf$/i, "");
};

const makeTmp = async (ctx: Ctx, id: string): Promise<Pending> => {
  const dir = sourcesDir(ctx.root);
  const tmp = join(dir, `.tmp-${id}-${randomBytes(4).toString("hex")}`);
  await mkdir(tmp, { recursive: true });
  const p = { tmp, final: join(dir, id) };
  ctx.pending.push(p);
  return p;
};

const claim = (ctx: Ctx, titre: string, key: string): string => {
  const id = slugId(titre, ctx.taken);
  ctx.taken.add(id);
  ctx.keys.set(key, id);
  return id;
};

const finish = async (ctx: Ctx, p: Pending, fm: SourceFrontmatter): Promise<void> => {
  await writeFile(join(p.tmp, "source.md"), renderSourceMd(fm));
  ctx.report.ecrites.push(fm.id);
};

const pad3 = (n: number): string => String(n).padStart(3, "0");

/** Copie une image dans `images/`, convertit l'avif en png. Renvoie le nom écrit. */
const putImage = async (
  ctx: Ctx,
  file: string,
  imagesDir: string,
  names: Set<string>,
): Promise<string> => {
  const ext = extname(file).toLowerCase();
  const stem = slugId(noExt(basename(file)), names);
  if (ext === ".avif") {
    const out = `${stem}.png`;
    names.add(stem);
    await ctx.deps.run("ffmpeg", ["-i", file, join(imagesDir, out)]);
    return out;
  }
  const out = `${stem}${ext}`;
  names.add(stem);
  await writeFile(join(imagesDir, out), await readFile(file));
  return out;
};

const addImages = async (
  ctx: Ctx,
  arg: string,
  files: string[],
  titre: string | undefined,
  groupe: boolean,
): Promise<void> => {
  const { today } = ctx.deps;
  const hashed = await Promise.all(
    files.map(async (file) => ({ file, empreinte: sha256(await readFile(file)) })),
  );
  if (groupe) {
    const kept: typeof hashed = [];
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const h of hashed) {
      if (seen.has(h.empreinte)) dupes.push(h.file);
      else {
        seen.add(h.empreinte);
        kept.push(h);
      }
    }
    const cle = `sha256:${sha256([...seen].sort().join(""))}`;
    const known = ctx.keys.get(cle);
    if (known) {
      ctx.report.deja.push({ arg, id: known });
      return;
    }
    const name = titre ?? basename(resolve(arg));
    const id = claim(ctx, name, cle);
    for (const file of dupes) ctx.report.deja.push({ arg: file, id });
    const p = await makeTmp(ctx, id);
    const imagesDir = join(p.tmp, "images");
    await mkdir(imagesDir);
    const names = new Set<string>();
    for (const h of kept) await putImage(ctx, h.file, imagesDir, names);
    await finish(ctx, p, {
      id,
      genre: "image",
      titre: name,
      origine_fichier: resolve(arg),
      cle,
      ajoutee: today(),
      etat: "brute",
    });
    return;
  }

  for (const h of hashed) {
    const key = sourceKey(h.file, h.empreinte);
    const known = ctx.keys.get(key);
    if (known) {
      ctx.report.deja.push({ arg: h.file, id: known });
      continue;
    }
    const name = titre ?? noExt(basename(h.file));
    const id = claim(ctx, name, key);
    const p = await makeTmp(ctx, id);
    const imagesDir = join(p.tmp, "images");
    await mkdir(imagesDir);
    await putImage(ctx, h.file, imagesDir, new Set());
    await finish(ctx, p, {
      id,
      genre: "image",
      titre: name,
      origine_fichier: resolve(h.file),
      empreinte: h.empreinte,
      cle: key,
      ajoutee: today(),
      etat: "brute",
    });
  }
};

const addPdf = async (ctx: Ctx, arg: string, titre: string | undefined): Promise<void> => {
  const { deps } = ctx;
  const remote = isUrl(arg);
  let bytes: Uint8Array | undefined;
  let empreinte: string | undefined;
  if (!remote) {
    bytes = new Uint8Array(await readFile(arg));
    empreinte = sha256(bytes);
  }
  const key = sourceKey(arg, empreinte);
  const known = ctx.keys.get(key);
  if (known) {
    ctx.report.deja.push({ arg, id: known });
    return;
  }
  if (remote) {
    const res = await deps.fetch(arg);
    if (!res.ok) throw new SourceError(`téléchargement refusé (${res.status}) : ${arg}`);
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  const name = titre ?? (remote ? urlTitle(arg) : noExt(basename(arg)));
  const id = claim(ctx, name, key);
  const p = await makeTmp(ctx, id);
  await writeFile(join(p.tmp, "source.pdf"), bytes!);
  await deps.run("pdftotext", ["-layout", "source.pdf", "texte.md"], { cwd: p.tmp });
  await mkdir(join(p.tmp, "pages"));
  await deps.run("pdftoppm", ["-r", "100", "-png", "source.pdf", "pages/p"], { cwd: p.tmp });
  const pages = (await readdir(join(p.tmp, "pages"))).filter((f) => f.endsWith(".png")).sort();
  for (const [i, f] of pages.entries()) {
    await rename(join(p.tmp, "pages", f), join(p.tmp, "pages", `${pad3(i + 1)}.png`));
  }
  await finish(ctx, p, {
    id,
    genre: "pdf",
    titre: name,
    ...(remote ? { url: arg } : { origine_fichier: resolve(arg), empreinte }),
    cle: key,
    ajoutee: deps.today(),
    etat: "brute",
  });
};

export async function addSource(
  root: string,
  arg: string,
  opts: { titre?: string; groupe?: boolean },
  deps: SourceDeps,
): Promise<AddReport> {
  const dir = sourcesDir(root);
  await mkdir(dir, { recursive: true });
  const existing = await listSources(root);
  const ctx: Ctx = {
    root,
    deps,
    taken: new Set(existing.map((s) => s.id)),
    keys: new Map(existing.map((s) => [s.cle, s.id])),
    pending: [],
    report: { ecrites: [], deja: [], notes: [] },
  };
  try {
    const isDir = !isUrl(arg) && (await stat(arg).catch(() => null))?.isDirectory() === true;
    if (isDir) {
      const files = (await readdir(arg))
        .filter((f) => IMAGE_EXTS.has(extname(f).toLowerCase()))
        .sort()
        .map((f) => join(arg, f));
      if (files.length === 0) throw new SourceError(`aucune image dans le dossier : ${arg}`);
      if (!opts.groupe && opts.titre !== undefined && files.length > 1) {
        ctx.report.notes.push("--titre ignoré pour un dossier sans --groupe");
      }
      await addImages(
        ctx,
        arg,
        files,
        opts.groupe || files.length === 1 ? opts.titre : undefined,
        opts.groupe === true,
      );
    } else {
      const genre = detectGenre(arg);
      if (genre === "image") await addImages(ctx, arg, [arg], opts.titre, false);
      else if (genre === "pdf") await addPdf(ctx, arg, opts.titre);
      else throw new SourceError(`genre pas encore géré : ${genre}`);
    }
    for (const p of ctx.pending) await rename(p.tmp, p.final);
    ctx.pending = [];
    return ctx.report;
  } catch (e) {
    for (const p of ctx.pending) await rm(p.tmp, { recursive: true, force: true });
    throw e;
  }
}
