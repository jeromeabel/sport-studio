import type { ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Plugin } from "vite";
import { guard, handleStudio, MAX_BODY, responseHeaders, type ApiRequest } from "./studio-api.ts";
import { askClaude, prepareClaude } from "./studio-claude.ts";

/** Réponse de Claude au fil de l'eau, une ligne JSON à la fois ; fermer la page l'arrête. */
async function answerClaude(
  root: string,
  port: number,
  req: ApiRequest,
  res: ServerResponse,
): Promise<void> {
  const refuse = (status: number, error: string) => {
    res.statusCode = status;
    for (const [k, v] of Object.entries(responseHeaders("application/json; charset=utf-8")))
      res.setHeader(k, v);
    res.end(JSON.stringify({ error }));
  };
  const refused = guard(port, req, false);
  if (refused) return refuse(403, refused);
  const ready = await prepareClaude(root, req.body);
  if ("error" in ready) return refuse(400, ready.error);
  if (res.destroyed) return;
  for (const [k, v] of Object.entries(responseHeaders("application/x-ndjson; charset=utf-8")))
    res.setHeader(k, v);
  res.flushHeaders();
  const stop = await askClaude(
    root,
    ready.question,
    ready.index,
    (line) => res.write(JSON.stringify(line) + "\n"),
    () => res.end(),
  );
  if (res.destroyed) stop();
  else res.on("close", stop);
}

/**
 * API du studio, seulement en `pnpm dev` : `/api/studio` sur la racine du dépôt, ou sur
 * `STUDIO_ROOT` (dossier de démo / d'essai). Le build ne contient rien de tout cela.
 */
export function studioPlugin(): Plugin {
  return {
    name: "sport-studio-api",
    apply: "serve",
    configureServer(server) {
      const root = process.env.STUDIO_ROOT ?? process.cwd();
      // Port réellement écouté (Vite peut en prendre un autre si 5173 est occupé).
      const port = () =>
        (server.httpServer?.address() as AddressInfo | null)?.port ??
        server.config.server.port ??
        5173;

      server.middlewares.use("/api/studio", (req, res) => {
        const send = (status: number, type: string, data: string | Uint8Array) => {
          res.statusCode = status;
          for (const [k, v] of Object.entries(responseHeaders(type))) res.setHeader(k, v);
          res.end(data);
        };
        const tooBig = () => {
          res.setHeader("Connection", "close");
          // La réponse part d'abord ; ensuite on coupe l'envoi du reste du corps.
          res.once("finish", () => req.destroy());
          send(
            413,
            "application/json; charset=utf-8",
            JSON.stringify({ error: "corps trop volumineux (10 Mo maximum)" }),
          );
        };

        if (Number(req.headers["content-length"] ?? 0) > MAX_BODY) {
          tooBig();
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        let refused = false;
        req.on("error", () => {
          if (refused || res.headersSent) return;
          refused = true;
          send(
            400,
            "application/json; charset=utf-8",
            JSON.stringify({ error: "requête interrompue" }),
          );
        });
        req.on("data", (chunk: Buffer) => {
          if (refused) return;
          size += chunk.length;
          if (size > MAX_BODY) {
            refused = true;
            chunks.length = 0;
            tooBig();
          } else chunks.push(chunk);
        });
        req.on("end", () => {
          if (refused) return;
          const headers: Record<string, string | undefined> = {};
          for (const [k, v] of Object.entries(req.headers)) {
            headers[k] = Array.isArray(v) ? v.join(", ") : v;
          }
          const request: ApiRequest = {
            method: req.method ?? "GET",
            url: req.originalUrl ?? req.url ?? "",
            headers,
            remoteAddress: req.socket.remoteAddress,
            body: new Uint8Array(Buffer.concat(chunks)),
          };
          if (request.method === "POST" && request.url === "/api/studio/claude") {
            answerClaude(root, port(), request, res).catch(() => {
              if (!res.headersSent) res.statusCode = 500;
              res.end(JSON.stringify({ error: "La question n'a pas pu partir." }) + "\n");
            });
            return;
          }
          handleStudio(root, port(), request, () => new Date()).then(
            (r) =>
              r.type === "png" || r.type === "zip"
                ? send(
                    r.status,
                    r.type === "png" ? "image/png" : "application/zip",
                    r.body as Uint8Array,
                  )
                : send(r.status, "application/json; charset=utf-8", JSON.stringify(r.body)),
            (e: unknown) =>
              send(500, "application/json; charset=utf-8", JSON.stringify({ error: String(e) })),
          );
        });
      });
    },
  };
}
