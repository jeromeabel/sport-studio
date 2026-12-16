import { createServer, type Server } from "node:http";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import {
  attachmentFiles,
  RetoursAnswers,
  RetoursQuestions,
  retoursHtml,
  summaryLines,
  unknownAnswers,
} from "../domain/retours.ts";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};
/** Images jointes comprises. */
const MAX_BODY = 20_000_000;

async function readJson(path: string): Promise<unknown> {
  const text = await readFile(path, "utf8");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${path} : JSON illisible`);
  }
}

function parsed<T>(
  r: { success: boolean; data?: T; error?: { issues: { path: PropertyKey[]; message: string }[] } },
  name: string,
): T {
  if (r.success) return r.data as T;
  throw new Error(
    (r.error?.issues ?? []).map((i) => `${name} : ${i.path.join(".")} ${i.message}`).join("\n"),
  );
}

export async function readQuestions(dir: string): Promise<RetoursQuestions> {
  return parsed(
    RetoursQuestions.safeParse(await readJson(join(dir, "questions.json"))),
    "questions.json",
  );
}

/** Images lues depuis la racine du studio (`data/captures/…`) ou le dossier du document (`./…`). */
async function readImages(root: string, dir: string, doc: RetoursQuestions) {
  const out = new Map<string, string>();
  for (const { src } of doc.items.flatMap((q) => q.images)) {
    if (out.has(src)) continue;
    const mime = MIME[extname(src).toLowerCase()];
    if (!mime) throw new Error(`image non gérée : ${src}`);
    const path = src.startsWith("./") ? resolve(dir, src) : resolve(root, src);
    const bytes = await readFile(path).catch(() => {
      throw new Error(`image introuvable : ${src}`);
    });
    out.set(src, `data:${mime};base64,${bytes.toString("base64")}`);
  }
  return out;
}

export async function buildRetours(root: string, dir: string): Promise<string> {
  const doc = await readQuestions(dir);
  const out = join(dir, "index.html");
  await writeFile(
    out,
    retoursHtml(doc, await readImages(root, dir, doc), `retours/${basename(dir)}`),
  );
  return out;
}

export async function retoursSummary(dir: string): Promise<{ lines: string[]; unknown: string[] }> {
  const doc = await readQuestions(dir);
  const raw = await readJson(join(dir, "reponses.json")).catch((e: NodeJS.ErrnoException) => {
    throw e.code === "ENOENT" ? new Error("pas encore de réponses (reponses.json absent)") : e;
  });
  const answers = parsed(RetoursAnswers.safeParse(raw), "reponses.json");
  // Images jointes : en fichiers, pour que l'agent les lise.
  const files = attachmentFiles(answers);
  if (files.length > 0) await mkdir(join(dir, "jointes"), { recursive: true });
  for (const f of files) await writeFile(join(dir, f.name), Buffer.from(f.base64, "base64"));
  return { lines: summaryLines(doc, answers), unknown: unknownAnswers(doc, answers) };
}

/** Sert un document sur 127.0.0.1 et écrit `reponses.json` à chaque changement. */
export function retoursServer(dir: string): Server {
  const file = join(dir, "reponses.json");
  // Écritures à la suite : la dernière réponse reçue est la dernière écrite.
  let queue: Promise<unknown> = Promise.resolve();
  const server = createServer(async (req, res) => {
    const end = (status: number, body: string | Buffer = "", type = "text/plain; charset=utf-8") =>
      res.writeHead(status, { "content-type": type, "cache-control": "no-store" }).end(body);
    try {
      const address = server.address();
      const host = `127.0.0.1:${typeof address === "object" ? address?.port : ""}`;
      // Une page d'un autre site ne doit ni lire ni écrire les réponses.
      if (req.headers.host !== host) return end(403);
      if (req.method === "GET" && req.url === "/")
        return end(200, await readFile(join(dir, "index.html")), "text/html; charset=utf-8");
      if (req.url !== "/reponses.json") return end(404);
      if (req.method === "GET") {
        const body = await readFile(file).catch(() => null);
        return body ? end(200, body, "application/json") : end(404);
      }
      if (req.method !== "POST") return end(405);
      if (req.headers.origin !== `http://${host}`) return end(403);
      if (!req.headers["content-type"]?.startsWith("application/json")) return end(415);
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (size > MAX_BODY) return end(413);
        chunks.push(chunk);
      }
      let json: unknown;
      try {
        json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {
        return end(400);
      }
      const answers = RetoursAnswers.safeParse(json);
      if (!answers.success) return end(400);
      const write = queue.then(async () => {
        await writeFile(`${file}.tmp`, `${JSON.stringify(answers.data, null, 2)}\n`);
        await rename(`${file}.tmp`, file);
      });
      queue = write.catch(() => {});
      await write;
      return end(204);
    } catch {
      return end(500);
    }
  });
  return server;
}
