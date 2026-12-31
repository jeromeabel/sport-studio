import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

export const MAX_UPLOAD = 5 * 1024 * 1024;

export type ShareOptions = {
  /** Segment secret de l'URL : sans lui, tout est 404. */
  token: string;
  bundle: Uint8Array;
  /** Fusionne un export de journal ; renvoie un compte rendu, lève si invalide. */
  onJournal: (text: string) => Promise<string>;
  /** Le bundle est parti vers le téléphone. */
  onBundle?: () => void;
};

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

const STYLE = `body{font:18px/1.5 system-ui,sans-serif;background:#16181d;color:#eee;margin:0;padding:24px;max-width:32rem}
a.btn,button{display:block;width:100%;box-sizing:border-box;min-height:56px;padding:14px;border-radius:12px;border:0;font:inherit;font-weight:600;text-align:center;text-decoration:none;background:#e8a33d;color:#16181d;margin:12px 0}
input{font:inherit;margin:12px 0;width:100%}h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:2rem}p.msg{padding:12px;border-radius:12px;background:#262a33}`;

const page = (body: string) => `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sport Studio — échange</title><style>${STYLE}</style></head><body>${body}</body></html>`;

const HOME = page(`<h1>Sport Studio — échange</h1>
<h2>1. Séances vers le téléphone</h2>
<a class="btn" href="bundle.zip" download="bundle.zip">Télécharger le bundle</a>
<p>Puis dans Sport Studio : Données → Importer, choisir <code>bundle.zip</code> dans Téléchargements.</p>
<h2>2. Journal vers l'ordinateur</h2>
<p>Dans Sport Studio : Paramètres → Journal → Exporter, puis le déposer ici.</p>
<form method="post" action="journal" enctype="multipart/form-data">
<input type="file" name="journal" accept=".json,application/json" required>
<button type="submit">Déposer le journal</button></form>`);

const result = (msg: string) =>
  page(
    `<h1>Sport Studio — échange</h1><p class="msg">${escapeHtml(msg)}</p><a class="btn" href="./">Retour</a>`,
  );

const CSP =
  "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

function send(
  res: ServerResponse,
  status: number,
  type: string,
  body: string | Uint8Array,
  extra: Record<string, string> = {},
) {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": CSP,
    ...extra,
  });
  res.end(body);
}

class TooLarge extends Error {}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers["content-length"] ?? 0);
    if (declared > MAX_UPLOAD + 64 * 1024) return reject(new TooLarge());
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_UPLOAD + 64 * 1024) {
        req.removeAllListeners("data");
        reject(new TooLarge());
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJournalField(req: IncomingMessage): Promise<string> {
  const body = await readBody(req);
  const type = req.headers["content-type"] ?? "";
  const form = await new Response(new Uint8Array(body), {
    headers: { "content-type": type },
  }).formData();
  const file = form.get("journal");
  if (!(file instanceof Blob)) throw new Error("aucun fichier reçu");
  if (file.size > MAX_UPLOAD) throw new TooLarge();
  return file.text();
}

/** Serveur d'échange du réseau local : page, bundle, dépôt du journal — tout sous `/<jeton>/`. */
export function createShareServer(o: ShareOptions): Server {
  const prefix = `/${o.token}/`;
  // Une fusion à la fois : deux dépôts simultanés écriraient la même entrée sous deux noms.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = (text: string) => {
    const run = queue.then(() => o.onJournal(text));
    queue = run.catch(() => undefined);
    return run;
  };
  return createServer(async (req, res) => {
    const path = (req.url ?? "").split("?")[0];
    const html = "text/html; charset=utf-8";
    if (req.method === "GET" && path === prefix) return send(res, 200, html, HOME);
    if (req.method === "GET" && path === `${prefix}bundle.zip`) {
      if (o.onBundle) res.once("finish", o.onBundle);
      return send(res, 200, "application/zip", o.bundle, {
        "content-disposition": 'attachment; filename="bundle.zip"',
      });
    }
    if (req.method === "POST" && path === `${prefix}journal`) {
      try {
        const summary = await serial(await readJournalField(req));
        return send(res, 200, html, result(`Journal reçu : ${summary}.`));
      } catch (e) {
        if (e instanceof TooLarge) {
          send(res, 413, html, result("Fichier trop gros (5 Mo au plus)."), {
            connection: "close",
          });
          return req.destroy();
        }
        const msg = e instanceof Error ? e.message : String(e);
        return send(res, 400, html, result(`Journal refusé, rien d'écrit : ${msg}`));
      }
    }
    send(res, 404, "text/plain; charset=utf-8", "introuvable");
  });
}
