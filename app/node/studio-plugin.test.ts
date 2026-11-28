import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { MAX_BODY } from "./studio-api.ts";
import { studioPlugin } from "./studio-plugin.ts";

type Handler = (req: unknown, res: unknown) => void;

function setup() {
  let handler: Handler | undefined;
  const plugin = studioPlugin();
  const server = {
    httpServer: null,
    config: { server: { port: 5173 } },
    middlewares: { use: (_p: string, h: Handler) => (handler = h) },
  };
  (plugin.configureServer as (s: unknown) => void)(server);
  const res = Object.assign(new EventEmitter(), {
    statusCode: 0,
    headersSent: false,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(k: string, v: string) {
      res.headers[k] = v;
    },
    end(data: unknown) {
      res.body = data;
      res.headersSent = true;
      res.emit("finish");
    },
  });
  const req = Object.assign(new EventEmitter(), {
    method: "PUT",
    url: "/api/studio/note",
    originalUrl: "/api/studio/note",
    headers: {} as Record<string, string>,
    socket: { remoteAddress: "127.0.0.1" },
    resume: vi.fn(),
    destroy: vi.fn(),
  });
  return { handler: handler!, req, res };
}

describe("studioPlugin", () => {
  it("corps flux > limite : 413 puis destruction de la requête", () => {
    const { handler, req, res } = setup();
    handler(req, res);
    req.emit("data", Buffer.alloc(MAX_BODY + 1));
    expect(res.statusCode).toBe(413);
    expect(req.destroy).toHaveBeenCalledTimes(1);
    req.emit("data", Buffer.alloc(10));
    req.emit("end");
    expect(res.statusCode).toBe(413);
  });

  it("Content-Length > limite : 413 puis destruction", () => {
    const { handler, req, res } = setup();
    req.headers["content-length"] = String(MAX_BODY + 1);
    handler(req, res);
    expect(res.statusCode).toBe(413);
    expect(req.destroy).toHaveBeenCalled();
  });

  it("erreur sur la requête : 400, pas de crash", () => {
    const { handler, req, res } = setup();
    handler(req, res);
    expect(() => req.emit("error", new Error("aborted"))).not.toThrow();
    expect(res.statusCode).toBe(400);
    expect(String(res.body)).toMatch(/requête interrompue/);
  });
});
