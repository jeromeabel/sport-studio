import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, extname, join, resolve } from "node:path";
import { promisify } from "node:util";
import {
  htmlToText,
  parseSceneTimes,
  stampName,
  stampText,
  vttToMarkdown,
} from "../domain/source-convert.ts";
import {
  detectGenre,
  SourceFrontmatterSchema,
  parseSourceMd,
  renderSourceMd,
  slugId,
  SourceError,
  sourceKey,
  type SourceFrontmatter,
} from "../domain/source.ts";
import {
  parseFiche,
  renderIndex,
  type IndexRow,
  type InvalidSourceRow,
} from "../domain/source-fiche.ts";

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

/** Une commande absente devient un message clair, en un seul endroit. */
const withMissingTool =
  (run: Run): Run =>
  async (cmd, args, opts) => {
    try {
      return await run(cmd, args, opts);
    } catch (e) {
      if ((e as { code?: unknown } | null)?.code === "ENOENT") {
        throw new SourceError(`outil manquant : ${cmd} (voir docs/sources.md)`);
      }
      throw e;
    }
  };

export const sourcesDir = (root: string): string => join(root, "data", "sources");

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Lit les `source.md` de `data/sources` (ignore `.tmp-*`, `INDEX.md` et tout ce qui n'est pas un dossier). */
async function readSources(
  root: string,
): Promise<{ sources: SourceFrontmatter[]; invalides: InvalidSourceRow[] }> {
  const dir = sourcesDir(root);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return { sources: [], invalides: [] };
  }
  const sources: SourceFrontmatter[] = [];
  const invalides: InvalidSourceRow[] = [];
  for (const name of names.sort()) {
    if (name.startsWith(".tmp-") || name === "INDEX.md") continue;
    let text: string;
    try {
      text = await readFile(join(dir, name, "source.md"), "utf8");
    } catch {
      continue;
    }
    try {
      sources.push(parseSourceMd(text));
    } catch (e) {
      invalides.push({ id: name, erreur: `${name}/source.md : ${errMsg(e)}` });
    }
  }
  return { sources, invalides };
}

/** Comme `readSources`, mais refuse en nommant le premier `source.md` invalide. */
export async function listSources(root: string): Promise<SourceFrontmatter[]> {
  const { sources, invalides } = await readSources(root);
  if (invalides.length > 0) throw new SourceError(invalides[0].erreur);
  return sources;
}

/** Écrit `data/sources/INDEX.md` ; une fiche illisible ou d'un autre id est signalée sur sa ligne. */
export async function writeIndex(root: string): Promise<{ path: string; erreurs: number }> {
  const dir = sourcesDir(root);
  let erreurs = 0;
  const rows: IndexRow[] = [];
  const { sources, invalides } = await readSources(root);
  erreurs += invalides.length;
  for (const source of sources) {
    let text: string;
    try {
      text = await readFile(join(dir, source.id, "fiche.md"), "utf8");
    } catch {
      rows.push({ source });
      continue;
    }
    try {
      const fiche = parseFiche(text);
      if (fiche.source !== source.id) {
        throw new SourceError(`source « ${fiche.source} » au lieu de « ${source.id} »`);
      }
      rows.push({ source, fiche });
    } catch (e) {
      erreurs++;
      rows.push({
        source,
        ficheErreur: errMsg(e)
          .replace(/^fiche invalide : /, "")
          .replace(/\s+/g, " "),
      });
    }
  }
  const path = join(dir, "INDEX.md");
  const tmp = join(dir, `.tmp-index-${randomBytes(4).toString("hex")}`);
  try {
    await writeFile(tmp, renderIndex(rows, invalides));
    await rename(tmp, path);
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
  return { path, erreurs };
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

/** Aucun `source.md` invalide n'est jamais écrit. */
const valid = (fm: SourceFrontmatter): SourceFrontmatter => {
  const r = SourceFrontmatterSchema.safeParse(fm);
  if (!r.success) {
    throw new SourceError(
      `source invalide : ${r.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`).join(" ; ")}`,
    );
  }
  return r.data;
};

const finish = async (ctx: Ctx, p: Pending, fm: SourceFrontmatter): Promise<void> => {
  await writeFile(join(p.tmp, "source.md"), renderSourceMd(valid(fm)));
  ctx.report.ecrites.push(fm.id);
};

/** Page et images : 60 s ; PDF (corps parfois lourd) : 5 min. */
const FETCH_TIMEOUT_MS = 60_000;
const PDF_TIMEOUT_MS = 300_000;

type Fetched = { ok: boolean; status: number; type: string | null; bytes: Uint8Array };

/** `fetch` avec délai, corps lu dans le même délai ; tout échec réseau devient une `SourceError` claire. */
const fetchOrThrow = async (
  ctx: Ctx,
  url: string,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<Fetched> => {
  try {
    const res = await ctx.deps.fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const bytes = res.ok ? new Uint8Array(await res.arrayBuffer()) : new Uint8Array();
    return { ok: res.ok, status: res.status, type: res.headers.get("content-type"), bytes };
  } catch (e) {
    const cause = e instanceof Error ? e.message : String(e);
    throw new SourceError(`téléchargement impossible : ${url} (${cause})`);
  }
};

const pad3 = (n: number): string => String(n).padStart(3, "0");

/** Copie une image dans `images/`, convertit l'avif en png. Renvoie le nom écrit. */
const putImage = async (
  ctx: Ctx,
  { file, bytes }: Hashed,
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
  await writeFile(join(imagesDir, out), bytes);
  return out;
};

/** Fichier lu une seule fois : empreinte et octets à copier. */
type Hashed = { file: string; empreinte: string; bytes: Uint8Array };

/** Par empreinte, garde le fichier au nom le plus court (l'original, pas « x (1) »), à égalité l'ordre des octets. */
const pickReps = (hashed: Hashed[]): { reps: Hashed[]; copies: Hashed[] } => {
  const best = new Map<string, Hashed>();
  const nameOf = (h: Hashed): string => basename(h.file);
  const shorter = (a: Hashed, b: Hashed): boolean =>
    nameOf(a).length !== nameOf(b).length
      ? nameOf(a).length < nameOf(b).length
      : Buffer.compare(Buffer.from(nameOf(a)), Buffer.from(nameOf(b))) < 0;
  for (const h of hashed) {
    const cur = best.get(h.empreinte);
    if (!cur || shorter(h, cur)) best.set(h.empreinte, h);
  }
  const keep = new Set(best.values());
  return { reps: hashed.filter((h) => keep.has(h)), copies: hashed.filter((h) => !keep.has(h)) };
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
    files.map(async (file) => {
      const bytes = new Uint8Array(await readFile(file));
      return { file, empreinte: sha256(bytes), bytes };
    }),
  );
  if (groupe) {
    const { reps: kept, copies } = pickReps(hashed);
    const seen = new Set(kept.map((h) => h.empreinte));
    const dupes = copies.map((h) => h.file);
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
    for (const h of kept) await putImage(ctx, h, imagesDir, names);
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

  const { reps, copies } = pickReps(hashed);
  for (const h of reps) {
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
    await putImage(ctx, h, imagesDir, new Set());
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
  for (const h of copies) {
    ctx.report.deja.push({ arg: h.file, id: ctx.keys.get(sourceKey(h.file, h.empreinte))! });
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
    const res = await fetchOrThrow(ctx, arg, PDF_TIMEOUT_MS);
    if (!res.ok) throw new SourceError(`téléchargement refusé (${res.status}) : ${arg}`);
    bytes = res.bytes;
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

const IMAGE_MAX_PAGE = 40;
const FRAMES_MAX = 60;

const subtitleFile = (names: string[], lang: "fr" | "en"): string | undefined =>
  names.filter((n) => n.startsWith(`st.${lang}`) && n.endsWith(".vtt")).sort()[0];

/** Renomme `NNN.jpg` en `NNN-mm-ss.jpg` (`NNN-h-mm-ss.jpg` au-delà d'une heure) d'après les instants de ffmpeg. */
const stampFrames = async (imagesDir: string, times: number[]): Promise<void> => {
  const files = (await readdir(imagesDir)).filter((f) => /^\d{3}\.jpg$/.test(f)).sort();
  for (const [i, f] of files.entries()) {
    if (i >= times.length) break;
    const name = `${pad3(i + 1)}-${stampName(times[i])}.jpg`;
    await rename(join(imagesDir, f), join(imagesDir, name));
  }
};

/** Première ligne « ERROR: » d'un échec de commande, sinon sa première ligne. */
const firstError = (e: unknown): string => {
  const msg = e instanceof Error ? e.message : String(e);
  const lines = msg
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const err = lines.find((l) => l.startsWith("ERROR:"));
  return (err ? err.slice(6).trim() : lines[0]) ?? "erreur inconnue";
};

const addVideo = async (ctx: Ctx, arg: string, titre: string | undefined): Promise<void> => {
  const { deps } = ctx;
  const key = sourceKey(arg);
  const known = ctx.keys.get(key);
  if (known) {
    ctx.report.deja.push({ arg, id: known });
    return;
  }
  let info: { title?: unknown; uploader?: unknown; duration?: unknown };
  try {
    info = JSON.parse(
      (await deps.run("yt-dlp", ["--dump-json", "--no-playlist", "--skip-download", arg])).stdout,
    );
  } catch (e) {
    if (e instanceof SyntaxError) throw new SourceError(`réponse de yt-dlp illisible : ${arg}`);
    if (e instanceof SourceError) throw e;
    throw new SourceError(`yt-dlp : ${firstError(e)}`);
  }
  const name = titre ?? (typeof info.title === "string" && info.title ? info.title : urlTitle(arg));
  const work = await mkdtemp(join(tmpdir(), "source-video-"));
  try {
    let subsError: string | undefined;
    try {
      await deps.run("yt-dlp", [
        "--no-playlist",
        "--skip-download",
        "--write-subs",
        "--write-auto-subs",
        // Liste courte : `fr.*,en.*` demande toutes les pistes traduites (cause probable de HTTP 429).
        "--sub-langs",
        "fr,fr-FR,fr-CA,en,en-US,en-GB,en-orig",
        "--sleep-subtitles",
        "1",
        "--sub-format",
        "vtt",
        "-o",
        join(work, "st"),
        arg,
      ]);
    } catch (e) {
      subsError = firstError(e);
    }
    const names = await readdir(work);
    const fr = subtitleFile(names, "fr");
    const en = fr ? undefined : subtitleFile(names, "en");
    const subFile = fr ?? en;
    const sousTitres = fr ? "fr" : en ? "en" : "aucun";
    const md = subFile ? vttToMarkdown(await readFile(join(work, subFile), "utf8")) : "";

    try {
      await deps.run("yt-dlp", [
        "--no-playlist",
        "-f",
        "worstvideo[height>=360]/worst",
        "-o",
        join(work, "v.%(ext)s"),
        arg,
      ]);
    } catch (e) {
      if (e instanceof SourceError) throw e;
      throw new SourceError(`yt-dlp : ${firstError(e)}`);
    }
    const video = (await readdir(work)).find((n) => n.startsWith("v."));
    if (!video) throw new SourceError(`vidéo non téléchargée : ${arg}`);

    const id = claim(ctx, name, key);
    const p = await makeTmp(ctx, id);
    const imagesDir = join(p.tmp, "images");
    await mkdir(imagesDir);
    const { stderr } = await deps.run("ffmpeg", [
      "-i",
      join(work, video),
      "-vf",
      "select='gt(scene,0.3)',showinfo,scale=640:-2",
      "-fps_mode",
      "vfr",
      "-frames:v",
      String(FRAMES_MAX),
      join(imagesDir, "%03d.jpg"),
    ]);
    const times = parseSceneTimes(stderr);
    const count = (await readdir(imagesDir)).length;
    await stampFrames(imagesDir, times);
    if (count === 0) ctx.report.notes.push(`aucune image clé détectée : ${id}`);
    if (count >= FRAMES_MAX && times.length > 0) {
      const last = times[Math.min(count, times.length) - 1];
      ctx.report.notes.push(
        `${id} : limite de ${FRAMES_MAX} images clés atteinte à ${stampText(last)}`,
      );
    }
    if (times.length < count) {
      ctx.report.notes.push(
        `${id} : instants inconnus pour ${count - times.length} image(s) clé(s)`,
      );
    }
    if (subsError) {
      const retry =
        sousTitres === "aucun"
          ? ` — pour réessayer : supprimer data/sources/${id} puis relancer`
          : "";
      const label = sousTitres === "aucun" ? "indisponibles" : "incomplets";
      ctx.report.notes.push(`${id} : sous-titres ${label} (${subsError})${retry}`);
    }
    if (sousTitres === "aucun")
      ctx.report.notes.push(`${id} : pas de sous-titres : images clés seules`);
    else await writeFile(join(p.tmp, "sous-titres.md"), `${md}\n`);

    await finish(ctx, p, {
      id,
      genre: "video",
      titre: name,
      url: arg,
      cle: key,
      sous_titres: sousTitres,
      ...(typeof info.uploader === "string" && info.uploader ? { chaine: info.uploader } : {}),
      ...(typeof info.duration === "number" ? { duree_s: info.duration } : {}),
      ajoutee: deps.today(),
      etat: "brute",
    });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
};

const IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

const remoteImageExt = (url: string, contentType: string | null): string => {
  const ext = extname(new URL(url).pathname).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"].includes(ext)) return ext;
  return IMAGE_TYPES[(contentType ?? "").split(";")[0].trim().toLowerCase()] ?? ".jpg";
};

/** Jeu de caractères : en-tête HTTP, sinon `<meta charset>` des premiers octets, sinon UTF-8. */
const decodeHtml = (bytes: Uint8Array, contentType: string | null): string => {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const label =
    /charset\s*=\s*["']?([\w-]+)/i.exec(contentType ?? "")?.[1] ??
    /<meta\b[^>]*charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
};

const addPage = async (ctx: Ctx, arg: string, titre: string | undefined): Promise<void> => {
  const { deps } = ctx;
  const key = sourceKey(arg);
  const known = ctx.keys.get(key);
  if (known) {
    ctx.report.deja.push({ arg, id: known });
    return;
  }
  const res = await fetchOrThrow(ctx, arg);
  if (!res.ok) throw new SourceError(`page inaccessible : ${res.status}`);
  const page = htmlToText(decodeHtml(res.bytes, res.type), arg);
  const name = titre ?? page.titre;
  const id = claim(ctx, name, key);
  const p = await makeTmp(ctx, id);
  await writeFile(join(p.tmp, "texte.md"), `# ${name}\n\nSource : ${arg}\n\n${page.texte}\n`);
  const imagesDir = join(p.tmp, "images");
  await mkdir(imagesDir);
  let n = 0;
  for (const imgUrl of page.images.slice(0, IMAGE_MAX_PAGE)) {
    try {
      const r = await fetchOrThrow(ctx, imgUrl);
      if (!r.ok) throw new SourceError(`${r.status}`);
      await writeFile(join(imagesDir, `${pad3(n + 1)}${remoteImageExt(imgUrl, r.type)}`), r.bytes);
      n += 1;
    } catch (e) {
      const cause = e instanceof Error ? e.message : String(e);
      ctx.report.notes.push(`image non téléchargée : ${imgUrl} (${cause})`);
    }
  }
  if (page.images.length > IMAGE_MAX_PAGE) {
    ctx.report.notes.push(`${id} : ${IMAGE_MAX_PAGE} images sur ${page.images.length} gardées`);
  }
  await finish(ctx, p, {
    id,
    genre: "page",
    titre: name,
    url: arg,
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
  const entries = (await readdir(dir)).filter((n) => !n.startsWith(".tmp-"));
  const ctx: Ctx = {
    root,
    deps: { ...deps, run: withMissingTool(deps.run) },
    taken: new Set([...entries, ...existing.map((s) => s.id)]),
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
      else if (genre === "video") await addVideo(ctx, arg, opts.titre);
      else await addPage(ctx, arg, opts.titre);
    }
    // Tout ou rien : si un renommage échoue, les dossiers déjà renommés de cet appel sont retirés.
    const moved: string[] = [];
    try {
      for (const p of ctx.pending) {
        await rename(p.tmp, p.final);
        moved.push(p.final);
      }
    } catch (e) {
      for (const f of moved) await rm(f, { recursive: true, force: true });
      throw e;
    }
    ctx.pending = [];
    if (ctx.report.ecrites.length > 0) {
      // Un index en échec ne défait jamais les sources déjà écrites.
      await writeIndex(root).catch((e: unknown) => {
        ctx.report.notes.push(`index non écrit : ${errMsg(e)}`);
      });
    }
    return ctx.report;
  } catch (e) {
    for (const p of ctx.pending) await rm(p.tmp, { recursive: true, force: true });
    throw e;
  }
}
