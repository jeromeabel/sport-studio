import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addSource, listSources, writeIndex, type Run, type SourceDeps } from "./source-add.ts";

let root: string;
let src: string;
let calls: { cmd: string; args: string[]; cwd?: string }[];
let failOn: string | null;
let failFfmpegOn: string | null;
let subs: string[];
let scenes: number[];
let videoDirs: string[];
let ytDlpTitle: string;
let timesOverride: number[] | null;
let enoent: string | null;

const fakeRun: Run = async (cmd, args, opts) => {
  calls.push({ cmd, args, cwd: opts?.cwd });
  if (enoent === cmd) throw Object.assign(new Error(`spawn ${cmd} ENOENT`), { code: "ENOENT" });
  if (failOn === cmd) throw new Error(`${cmd} a échoué`);
  if (cmd === "yt-dlp") {
    if (args.includes("--dump-json")) {
      return {
        stdout: JSON.stringify({ title: ytDlpTitle, uploader: "Chaîne X", duration: 321 }),
        stderr: "",
      };
    }
    const out = args[args.indexOf("-o") + 1];
    if (args.includes("--write-subs")) {
      if (failOn === "subs")
        throw new Error(
          "Command failed: yt-dlp …\nWARNING: vieux\nERROR: Unable to download video subtitles for 'fr': HTTP Error 429: Too Many Requests\n",
        );
      for (const name of subs)
        await writeFile(
          join(dirname(out), name),
          `WEBVTT\n\n00:00:00.000 --> 00:00:02.000\ntexte ${name}\n`,
        );
    } else {
      videoDirs.push(dirname(out));
      if (failOn === "download") throw new Error("yt-dlp a échoué");
      await writeFile(join(dirname(out), "v.mp4"), "video");
    }
    return { stdout: "", stderr: "" };
  }
  if (cmd === "ffmpeg" && args[args.length - 1].includes("%03d")) {
    for (const [i] of scenes.entries()) {
      await writeFile(args[args.length - 1].replace("%03d", String(i + 1).padStart(3, "0")), "jpg");
    }
    return {
      stdout: "",
      stderr: (timesOverride ?? scenes)
        .map((t) => `[Parsed_showinfo] pts_time:${t} pos:1`)
        .join("\n"),
    };
  }
  if (cmd === "ffmpeg" && failFfmpegOn && args[1].endsWith(failFfmpegOn))
    throw new Error("ffmpeg a échoué");
  if (cmd === "ffmpeg") await writeFile(args[args.length - 1], "png");
  if (cmd === "pdftotext") await writeFile(join(opts!.cwd!, args[args.length - 1]), "texte");
  if (cmd === "pdftoppm") {
    await writeFile(join(opts!.cwd!, "pages", "p-1.png"), "p1");
    await writeFile(join(opts!.cwd!, "pages", "p-2.png"), "p2");
  }
  return { stdout: "", stderr: "" };
};
const fakeFetch = (async () =>
  new Response(new Uint8Array([37, 80, 68, 70]))) as unknown as typeof fetch;
const htmlFetch = (pages: Record<string, Response | Error>): typeof fetch =>
  (async (url: string) => {
    const r = pages[url];
    if (r instanceof Error) throw r;
    return r ? r.clone() : new Response("", { status: 404 });
  }) as unknown as typeof fetch;
const deps = (): SourceDeps => ({ run: fakeRun, fetch: fakeFetch, today: () => "2026-12-03" });
const sources = () => readdir(join(root, "data", "sources"));

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "src-root-"));
  src = await mkdtemp(join(tmpdir(), "src-in-"));
  calls = [];
  failOn = null;
  failFfmpegOn = null;
  subs = [];
  scenes = [12, 75];
  videoDirs = [];
  ytDlpTitle = "Ma vidéo de test";
  timesOverride = null;
  enoent = null;
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  await rm(src, { recursive: true, force: true });
});

describe("addSource", () => {
  it("écrit une image png", async () => {
    await writeFile(join(src, "Téléchargement (1).png"), "aaa");
    const r = await addSource(root, join(src, "Téléchargement (1).png"), {}, deps());
    expect(r.ecrites).toEqual(["telechargement-1"]);
    const dir = join(root, "data", "sources", "telechargement-1");
    const fm = (await listSources(root))[0];
    expect(fm.genre).toBe("image");
    expect(fm.etat).toBe("brute");
    expect(fm.cle).toBe(`sha256:${fm.empreinte}`);
    expect(await readFile(join(dir, "images", "telechargement-1.png"), "utf8")).toBe("aaa");
  });

  it("refuse la même image deux fois", async () => {
    await writeFile(join(src, "x.png"), "aaa");
    await addSource(root, join(src, "x.png"), {}, deps());
    const r = await addSource(root, join(src, "x.png"), {}, deps());
    expect(r.deja).toEqual([{ arg: join(src, "x.png"), id: "x" }]);
    expect(r.ecrites).toEqual([]);
    expect(await sources()).toEqual(["INDEX.md", "x"]);
  });

  it("dossier : une source par image, doublon signalé", async () => {
    await writeFile(join(src, "a.jpg"), "same");
    await writeFile(join(src, "a (1).jpg"), "same");
    await writeFile(join(src, "b.png"), "other");
    const r = await addSource(root, src, {}, deps());
    expect(r.ecrites).toEqual(["a", "b"]);
    expect(r.deja).toEqual([{ arg: join(src, "a (1).jpg"), id: "a" }]);
    expect((await sources()).sort()).toEqual(["INDEX.md", "a", "b"]);
    expect((await listSources(root))[0].titre).toBe("a");
  });

  it("dossier --groupe : une source, doublon écarté", async () => {
    await writeFile(join(src, "a.jpg"), "same");
    await writeFile(join(src, "a (1).jpg"), "same");
    await writeFile(join(src, "b.png"), "other");
    const r = await addSource(root, src, { groupe: true, titre: "Mon lot" }, deps());
    expect(r.ecrites).toEqual(["mon-lot"]);
    expect(r.deja).toHaveLength(1);
    expect(await readdir(join(root, "data", "sources", "mon-lot", "images"))).toHaveLength(2);
    const again = await addSource(root, src, { groupe: true }, deps());
    expect(again.ecrites).toEqual([]);
    expect(again.deja.at(-1)?.id).toBe("mon-lot");
  });

  it("avif converti en png", async () => {
    await writeFile(join(src, "z.avif"), "avif");
    await addSource(root, join(src, "z.avif"), {}, deps());
    expect(calls[0].cmd).toBe("ffmpeg");
    expect(await readdir(join(root, "data", "sources", "z", "images"))).toEqual(["z.png"]);
  });

  it("PDF local", async () => {
    await writeFile(join(src, "doc.pdf"), "%PDF");
    const r = await addSource(root, join(src, "doc.pdf"), {}, deps());
    expect(r.ecrites).toEqual(["doc"]);
    expect(calls.find((c) => c.cmd === "pdftotext")?.args).toContain("-layout");
    const ppm = calls.find((c) => c.cmd === "pdftoppm")!;
    expect(ppm.args).toEqual(expect.arrayContaining(["-r", "100"]));
    const dir = join(root, "data", "sources", "doc");
    expect(await readdir(join(dir, "pages"))).toEqual(["001.png", "002.png"]);
    expect(await readFile(join(dir, "texte.md"), "utf8")).toBe("texte");
  });

  it("PDF par URL", async () => {
    const r = await addSource(root, "https://exemple.org/a/Fiche%20Jambes.pdf", {}, deps());
    expect(r.ecrites).toEqual(["fiche-jambes"]);
    expect((await listSources(root))[0].url).toBe("https://exemple.org/a/Fiche%20Jambes.pdf");
  });

  it("échec de pdftoppm : rien d'écrit", async () => {
    await writeFile(join(src, "doc.pdf"), "%PDF");
    failOn = "pdftoppm";
    await expect(addSource(root, join(src, "doc.pdf"), {}, deps())).rejects.toThrow();
    expect(await sources()).toEqual([]);
  });

  it("téléchargement refusé : rien d'écrit", async () => {
    const bad = (async () => new Response("", { status: 404 })) as unknown as typeof fetch;
    await expect(
      addSource(root, "https://exemple.org/x.pdf", {}, { ...deps(), fetch: bad }),
    ).rejects.toThrow(/404/);
    expect(await sources()).toEqual([]);
  });

  it("dossier : l'original gagne sur sa copie même si la copie trie avant", async () => {
    await writeFile(join(src, "x (1).jpg"), "same");
    await writeFile(join(src, "x.jpg"), "same");
    const r = await addSource(root, src, {}, deps());
    expect(r.ecrites).toEqual(["x"]);
    expect(r.deja).toEqual([{ arg: join(src, "x (1).jpg"), id: "x" }]);
  });

  it("un dossier non-source existant n'est jamais écrasé par un id", async () => {
    await mkdir(join(root, "data", "sources", "x"), { recursive: true });
    await writeFile(join(root, "data", "sources", "x", "perso.txt"), "garde");
    await writeFile(join(src, "x.png"), "aaa");
    const r = await addSource(root, join(src, "x.png"), {}, deps());
    expect(r.ecrites).toEqual(["x-2"]);
    expect(await readFile(join(root, "data", "sources", "x", "perso.txt"), "utf8")).toBe("garde");
  });

  it("réseau en échec : message clair, rien d'écrit (PDF)", async () => {
    const down = htmlFetch({ "https://exemple.org/x.pdf": new Error("ENOTFOUND") });
    await expect(
      addSource(root, "https://exemple.org/x.pdf", {}, { ...deps(), fetch: down }),
    ).rejects.toThrow(/téléchargement impossible : https:\/\/exemple.org\/x.pdf \(ENOTFOUND\)/);
    expect(await sources()).toEqual([]);
  });

  it("dossier : ffmpeg échoue sur la 2e image, tout est annulé", async () => {
    await writeFile(join(src, "a.avif"), "1");
    await writeFile(join(src, "b.avif"), "2");
    failFfmpegOn = "b.avif";
    await expect(addSource(root, src, {}, deps())).rejects.toThrow();
    expect(await sources()).toEqual([]);
  });
});

describe("addSource : vidéo d'un autre site", () => {
  it("Vimeo passe par yt-dlp, clé = URL", async () => {
    const r = await addSource(root, "https://vimeo.com/123456", {}, deps());
    expect(r.ecrites).toEqual(["ma-video-de-test"]);
    expect((await listSources(root))[0]).toMatchObject({
      genre: "video",
      cle: "https://vimeo.com/123456",
    });
  });
});

describe("addSource : vidéo", () => {
  const url = "https://youtu.be/abc123";

  it("sous-titres fr préférés à en, images clés datées, vidéo effacée", async () => {
    subs = ["st.en-US.vtt", "st.fr-FR.vtt", "st.en.vtt"];
    const r = await addSource(root, url, {}, deps());
    expect(r.ecrites).toEqual(["ma-video-de-test"]);
    const dir = join(root, "data", "sources", "ma-video-de-test");
    const fm = (await listSources(root))[0];
    expect(fm).toMatchObject({
      genre: "video",
      url,
      cle: "youtube:abc123",
      sous_titres: "fr",
      chaine: "Chaîne X",
      duree_s: 321,
    });
    expect(await readFile(join(dir, "sous-titres.md"), "utf8")).toContain("texte st.fr-FR.vtt");
    expect((await readdir(dir)).sort()).toEqual(["images", "source.md", "sous-titres.md"]);
    expect(await readdir(join(dir, "images"))).toEqual(["001-00-12.jpg", "002-01-15.jpg"]);
    expect(videoDirs).toHaveLength(1);
    expect(existsSync(videoDirs[0])).toBe(false);
    const ff = calls.find((c) => c.cmd === "ffmpeg")!;
    expect(ff.args.join(" ")).toContain("frames:v 60");
    expect(ff.args.join(" ")).toContain("-fps_mode vfr");
    expect(ff.args).not.toContain("-vsync");
    const st = calls.find((c) => c.args.includes("--write-subs"))!;
    expect(st.args[st.args.indexOf("--sub-langs") + 1]).not.toContain("*");
    expect(st.args).toContain("--sleep-subtitles");
  });

  it("image clé au-delà d'une heure : h-mm-ss dans le nom", async () => {
    scenes = [3723];
    await addSource(root, url, {}, deps());
    expect(await readdir(join(root, "data", "sources", "ma-video-de-test", "images"))).toEqual([
      "001-1-02-03.jpg",
    ]);
  });

  it("sans sous-titres : images clés seules, note, source écrite", async () => {
    const r = await addSource(root, url, {}, deps());
    expect(r.notes).toContain("ma-video-de-test : pas de sous-titres : images clés seules");
    expect((await listSources(root))[0].sous_titres).toBe("aucun");
    expect(await readdir(join(root, "data", "sources", "ma-video-de-test"))).not.toContain(
      "sous-titres.md",
    );
  });

  it("limite d'images clés atteinte : note avec l'instant de la dernière", async () => {
    scenes = Array.from({ length: 60 }, (_, i) => 5 + i * 5);
    const r = await addSource(root, url, {}, deps());
    expect(r.notes).toContain("ma-video-de-test : limite de 60 images clés atteinte à 05:00");
  });

  it("sous-titres en échec (429) : source écrite quand même, note avec la cause", async () => {
    failOn = "subs";
    const r = await addSource(root, url, {}, deps());
    expect(r.ecrites).toHaveLength(1);
    const note = r.notes.find((n) => n.startsWith("ma-video-de-test : sous-titres indisponibles"))!;
    expect(note).toContain("HTTP Error 429");
    expect(note).toContain(
      " — pour réessayer : supprimer data/sources/ma-video-de-test puis relancer",
    );
    expect((await listSources(root))[0].sous_titres).toBe("aucun");
  });

  it("sous-titres en échec mais un fichier arrivé : « incomplets », sans conseil de réessai", async () => {
    failOn = "subs";
    subs = [];
    const run: Run = async (cmd, args, opts) => {
      if (cmd === "yt-dlp" && args.includes("--write-subs")) {
        await writeFile(join(dirname(args[args.indexOf("-o") + 1]), "st.en.vtt"), "WEBVTT\n");
      }
      return fakeRun(cmd, args, opts);
    };
    const r = await addSource(root, url, {}, { ...deps(), run });
    const note = r.notes.find((n) => n.includes("sous-titres incomplets"))!;
    expect(note).toContain("ma-video-de-test : sous-titres incomplets (");
    expect(note).not.toContain("pour réessayer");
  });

  it("limite atteinte : l'instant est celui de la dernière image écrite, et l'autre note reste", async () => {
    scenes = Array.from({ length: 60 }, (_, i) => 5 + i * 5);
    timesOverride = scenes.slice(0, 58);
    const r = await addSource(root, url, {}, deps());
    expect(r.notes).toContain("ma-video-de-test : limite de 60 images clés atteinte à 04:50");
    expect(r.notes).toContain("ma-video-de-test : instants inconnus pour 2 image(s) clé(s)");
  });

  it("limite atteinte avec trop d'instants : on s'arrête à la 60e", async () => {
    scenes = Array.from({ length: 60 }, (_, i) => 5 + i * 5);
    timesOverride = [...scenes, 400, 500];
    const r = await addSource(root, url, {}, deps());
    expect(r.notes).toContain("ma-video-de-test : limite de 60 images clés atteinte à 05:00");
  });

  it("yt-dlp en échec : message clair, sans sortie brute", async () => {
    failOn = "yt-dlp";
    await expect(addSource(root, url, {}, deps())).rejects.toThrow("yt-dlp : yt-dlp a échoué");
    failOn = "download";
    await expect(addSource(root, url, {}, deps())).rejects.toThrow("yt-dlp : yt-dlp a échoué");
  });

  it("outil absent (ENOENT) : « outil manquant »", async () => {
    for (const cmd of ["yt-dlp", "ffmpeg"]) {
      enoent = cmd;
      await expect(addSource(root, url, {}, deps())).rejects.toThrow(
        `outil manquant : ${cmd} (voir docs/sources.md)`,
      );
    }
  });

  it("--no-playlist sur les trois appels yt-dlp", async () => {
    await addSource(root, url, {}, deps());
    const yt = calls.filter((c) => c.cmd === "yt-dlp");
    expect(yt).toHaveLength(3);
    for (const c of yt) expect(c.args).toContain("--no-playlist");
  });

  it("--titre l'emporte sur le titre de la vidéo", async () => {
    const r = await addSource(root, url, { titre: "Gainage" }, deps());
    expect(r.ecrites).toEqual(["gainage"]);
  });

  it("yt-dlp échoue au téléchargement : rien d'écrit, vidéo effacée", async () => {
    failOn = "download";
    await expect(addSource(root, url, {}, deps())).rejects.toThrow();
    expect(await sources()).toEqual([]);
    expect(existsSync(videoDirs[0])).toBe(false);
  });

  it("même vidéo sous deux URL : la 2e est déjà là, sans appel réseau", async () => {
    await addSource(root, "https://youtu.be/abc123", {}, deps());
    const before = calls.length;
    const r = await addSource(root, "https://www.youtube.com/watch?v=abc123&t=30s", {}, deps());
    expect(r.ecrites).toEqual([]);
    expect(r.deja).toEqual([
      { arg: "https://www.youtube.com/watch?v=abc123&t=30s", id: "ma-video-de-test" },
    ]);
    expect(calls).toHaveLength(before);
  });
});

describe("addSource : page web", () => {
  const url = "https://exemple.org/p/article";
  const html = `<html><title>T</title><body><article><h1>Gainage</h1><p>Texte</p>
    <img src="/ok.png"><img src="/ko.jpg"></article></body></html>`;

  it("404 : page inaccessible, rien d'écrit", async () => {
    await expect(addSource(root, url, {}, { ...deps(), fetch: htmlFetch({}) })).rejects.toThrow(
      "page inaccessible : 404",
    );
    expect(await sources()).toEqual([]);
  });

  it("réseau en échec : téléchargement impossible, rien d'écrit", async () => {
    const down = htmlFetch({ [url]: new Error("délai dépassé") });
    await expect(addSource(root, url, {}, { ...deps(), fetch: down })).rejects.toThrow(
      /téléchargement impossible : .*\(délai dépassé\)/,
    );
    expect(await sources()).toEqual([]);
  });

  it("200 avec une image en 404 : source écrite, note sur l'image", async () => {
    const f = htmlFetch({
      [url]: new Response(html, { status: 200 }),
      "https://exemple.org/ok.png": new Response("png", {
        headers: { "content-type": "image/png" },
      }),
    });
    const r = await addSource(root, url, {}, { ...deps(), fetch: f });
    expect(r.ecrites).toEqual(["gainage"]);
    expect(r.notes.some((n) => n.includes("https://exemple.org/ko.jpg"))).toBe(true);
    const dir = join(root, "data", "sources", "gainage");
    expect(await readdir(join(dir, "images"))).toEqual(["001.png"]);
    const texte = await readFile(join(dir, "texte.md"), "utf8");
    expect(texte.startsWith(`# Gainage\n\nSource : ${url}\n`)).toBe(true);
    expect(texte).toContain("Texte");
    expect((await listSources(root))[0]).toMatchObject({ genre: "page", url, cle: url });
  });

  it("corps de page illisible (délai) : téléchargement impossible, rien d'écrit", async () => {
    const broken = new Response(
      new ReadableStream({
        start: (c) => c.error(new Error("The operation was aborted due to timeout")),
      }),
    );
    await expect(
      addSource(root, url, {}, { ...deps(), fetch: htmlFetch({ [url]: broken }) }),
    ).rejects.toThrow(/téléchargement impossible : .*aborted due to timeout/);
    expect(await sources()).toEqual([]);
  });

  it("corps d'image illisible : note, pas d'échec", async () => {
    const broken = new Response(
      new ReadableStream({ start: (c) => c.error(new Error("coupé net")) }),
    );
    const f = htmlFetch({ [url]: new Response(html), "https://exemple.org/ok.png": broken });
    const r = await addSource(root, url, {}, { ...deps(), fetch: f });
    expect(r.ecrites).toEqual(["gainage"]);
    expect(
      r.notes.some((n) => n.includes("téléchargement impossible") && n.includes("coupé net")),
    ).toBe(true);
  });

  it("titre vide : refusé avant d'écrire un source.md invalide", async () => {
    const f = htmlFetch({ [url]: new Response(html) });
    await expect(addSource(root, url, { titre: "" }, { ...deps(), fetch: f })).rejects.toThrow(
      /source invalide/,
    );
    expect(await sources()).toEqual([]);
  });

  it("page en ISO-8859-1 : décodée selon le charset", async () => {
    const latin = new Uint8Array([
      ...Buffer.from("<article><h1>Cr", "latin1"),
      0xe9,
      ...Buffer.from("ation</h1><p>x</p></article>", "latin1"),
    ]);
    const f = htmlFetch({
      [url]: new Response(latin, { headers: { "content-type": "text/html; charset=ISO-8859-1" } }),
    });
    const r = await addSource(root, url, {}, { ...deps(), fetch: f });
    expect(r.ecrites).toEqual(["creation"]);
  });

  it("page avec <meta charset> : décodée selon la balise", async () => {
    const latin = new Uint8Array([
      ...Buffer.from('<meta charset="windows-1252"><article><h1>Cr', "latin1"),
      0xe9,
      ...Buffer.from("ation</h1></article>", "latin1"),
    ]);
    const f = htmlFetch({ [url]: new Response(latin) });
    const r = await addSource(root, url, {}, { ...deps(), fetch: f });
    expect(r.ecrites).toEqual(["creation"]);
  });

  it("image en échec réseau : note, pas d'échec", async () => {
    const f = htmlFetch({
      [url]: new Response(html, { status: 200 }),
      "https://exemple.org/ok.png": new Error("coupé"),
    });
    const r = await addSource(root, url, {}, { ...deps(), fetch: f });
    expect(r.ecrites).toEqual(["gainage"]);
    expect(r.notes.some((n) => n.includes("coupé"))).toBe(true);
  });
});

describe("listSources", () => {
  it("ignore .tmp-* et INDEX.md", async () => {
    const dir = join(root, "data", "sources");
    await mkdir(join(dir, ".tmp-x"), { recursive: true });
    await writeFile(join(dir, ".tmp-x", "source.md"), "pas du yaml");
    await writeFile(join(dir, "INDEX.md"), "index");
    expect(await listSources(root)).toEqual([]);
  });
});

describe("source.md invalide", () => {
  const bad = async () => {
    const dir = join(root, "data", "sources", "cassee");
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "source.md"), "pas du yaml");
  };

  it("listSources nomme le dossier", async () => {
    await bad();
    await expect(listSources(root)).rejects.toThrow("cassee/source.md : ");
  });

  it("addSource refuse en nommant le fichier", async () => {
    await bad();
    await writeFile(join(src, "x.png"), "aaa");
    await expect(addSource(root, join(src, "x.png"), {}, deps())).rejects.toThrow(
      "cassee/source.md : ",
    );
  });

  it("writeIndex montre la source sur sa ligne, sans `|` brut dans l'erreur", async () => {
    await bad();
    const r = await writeIndex(root);
    expect(r.erreurs).toBe(1);
    const row = (await readFile(r.path, "utf8")).split("\n").find((l) => l.includes("cassee"))!;
    expect(row).toContain("source invalide :");
    expect(row.replace(/\\\|/g, "").split("|").length).toBe(10);
  });
});

describe("index non écrit", () => {
  it("note `index non écrit` ; la source reste", async () => {
    const idx = join(root, "data", "sources", "INDEX.md");
    await mkdir(join(idx, "occupe"), { recursive: true });
    await writeFile(join(src, "x.png"), "aaa");
    const r = await addSource(root, join(src, "x.png"), {}, deps());
    expect(r.ecrites).toEqual(["x"]);
    expect(r.notes.some((n) => n.startsWith("index non écrit : "))).toBe(true);
    expect(existsSync(join(root, "data", "sources", "x", "source.md"))).toBe(true);
  });
});

describe("writeIndex", () => {
  it("addSource écrit l'index après un ajout", async () => {
    await writeFile(join(src, "x.png"), "aaa");
    await addSource(root, join(src, "x.png"), {}, deps());
    const index = await readFile(join(root, "data", "sources", "INDEX.md"), "utf8");
    expect(index).toContain("[[x/source]]");
    expect(index).toContain("1 source · 1 brute");
  });

  it("fiche invalide : erreurs 1, index écrit", async () => {
    await writeFile(join(src, "x.png"), "aaa");
    await addSource(root, join(src, "x.png"), {}, deps());
    await writeFile(
      join(root, "data", "sources", "x", "fiche.md"),
      "---\nsource: x\nexercices:\n  - nom: N\n    statut: ajoute\n---\n",
    );
    const r = await writeIndex(root);
    expect(r.erreurs).toBe(1);
    expect(await readFile(r.path, "utf8")).toContain("fiche invalide :");
  });

  it("fiche d'un autre id : erreur sur la ligne", async () => {
    await writeFile(join(src, "x.png"), "aaa");
    await addSource(root, join(src, "x.png"), {}, deps());
    await writeFile(
      join(root, "data", "sources", "x", "fiche.md"),
      "---\nsource: autre\nexercices: []\n---\n",
    );
    const r = await writeIndex(root);
    expect(r.erreurs).toBe(1);
    expect(await readFile(r.path, "utf8")).toContain(
      "fiche invalide : source « autre » au lieu de « x »",
    );
  });

  it("fiche valide : comptes dans la ligne", async () => {
    await writeFile(join(src, "x.png"), "aaa");
    await addSource(root, join(src, "x.png"), {}, deps());
    await writeFile(
      join(root, "data", "sources", "x", "fiche.md"),
      "---\nsource: x\nexercices:\n  - nom: N\n    statut: nouveau\n---\nlibre",
    );
    const r = await writeIndex(root);
    expect(r.erreurs).toBe(0);
    expect(await readFile(r.path, "utf8")).toContain(
      "| [[x/source]] | image | brute | 1 | 1 | 0 | 0 | 0 |",
    );
  });
});
