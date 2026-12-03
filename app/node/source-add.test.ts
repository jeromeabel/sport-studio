import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addSource, listSources, type Run, type SourceDeps } from "./source-add.ts";

let root: string;
let src: string;
let calls: { cmd: string; args: string[]; cwd?: string }[];
let failOn: string | null;

const fakeRun: Run = async (cmd, args, opts) => {
  calls.push({ cmd, args, cwd: opts?.cwd });
  if (failOn === cmd) throw new Error(`${cmd} a échoué`);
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
const deps = (): SourceDeps => ({ run: fakeRun, fetch: fakeFetch, today: () => "2026-12-03" });
const sources = () => readdir(join(root, "data", "sources"));

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "src-root-"));
  src = await mkdtemp(join(tmpdir(), "src-in-"));
  calls = [];
  failOn = null;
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
    expect(await sources()).toEqual(["x"]);
  });

  it("dossier : une source par image, doublon signalé", async () => {
    await writeFile(join(src, "a.jpg"), "same");
    await writeFile(join(src, "a (1).jpg"), "same");
    await writeFile(join(src, "b.png"), "other");
    const r = await addSource(root, src, {}, deps());
    expect(r.ecrites).toEqual(["a-1", "b"]);
    expect(r.deja).toHaveLength(1);
    expect(r.deja[0].id).toBe("a-1");
    expect((await sources()).sort()).toEqual(["a-1", "b"]);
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

  it("genre vidéo pas encore géré", async () => {
    await expect(addSource(root, "https://youtu.be/abc", {}, deps())).rejects.toThrow(/pas encore/);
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
