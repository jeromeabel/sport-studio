import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createShareServer, MAX_UPLOAD } from "./share";

const TOKEN = "t0k3n";
let server: Server;
let base: string;
let received: string[];

beforeEach(async () => {
  received = [];
  server = createShareServer({
    token: TOKEN,
    bundle: new Uint8Array([1, 2, 3]),
    onJournal: async (text) => {
      if (text === "bad") throw new Error("export <invalide>");
      received.push(text);
      return "1 nouvelle";
    },
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => new Promise<void>((r) => server.close(() => r())));

const upload = (content: string) => {
  const form = new FormData();
  form.append("journal", new Blob([content], { type: "application/json" }), "journal-x.json");
  return fetch(`${base}/${TOKEN}/journal`, { method: "POST", body: form });
};

describe("createShareServer", () => {
  it("page sous le jeton, sans script, CSP stricte", async () => {
    const res = await fetch(`${base}/${TOKEN}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    const html = await res.text();
    expect(html).toContain('href="bundle.zip"');
    expect(html).toContain('action="journal"');
    expect(html).not.toContain("<script");
  });

  it("bundle en téléchargement", async () => {
    const res = await fetch(`${base}/${TOKEN}/bundle.zip`);
    expect(res.headers.get("content-disposition")).toContain("bundle.zip");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("sans jeton ou chemin inconnu → 404", async () => {
    for (const p of ["/", "/bundle.zip", "/autre/bundle.zip", `/${TOKEN}/x`]) {
      expect((await fetch(`${base}${p}`)).status).toBe(404);
    }
  });

  it("dépôt du journal → fusion et compte rendu", async () => {
    const res = await upload('{"a":1}');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("1 nouvelle");
    expect(received).toEqual(['{"a":1}']);
  });

  it("journal invalide → 400, message échappé", async () => {
    const res = await upload("bad");
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("export &lt;invalide&gt;");
  });

  it("trop gros → 413", async () => {
    const res = await upload("x".repeat(MAX_UPLOAD + 1)).catch(() => null);
    if (res) expect(res.status).toBe(413);
    expect(received).toEqual([]);
  });
});
