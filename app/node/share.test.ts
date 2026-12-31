import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createShareServer, MAX_UPLOAD } from "./share.ts";

const TOKEN = "t0k3n";
let server: Server;
let base: string;
let received: string[];
let downloads: number;

beforeEach(async () => {
  received = [];
  downloads = 0;
  server = createShareServer({
    token: TOKEN,
    bundle: new Uint8Array([1, 2, 3]),
    onJournal: async (text) => {
      if (text === "bad") throw new Error("export <invalide>");
      received.push(text);
      return "1 nouvelle";
    },
    onBundle: () => void downloads++,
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

  it("prévient quand les données sont téléchargées, pas à l'ouverture de la page", async () => {
    await (await fetch(`${base}/${TOKEN}/`)).text();
    expect(downloads).toBe(0);
    await (await fetch(`${base}/${TOKEN}/bundle.zip`)).arrayBuffer();
    await expect.poll(() => downloads).toBe(1);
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

  it("dépôts simultanés : fusions l'une après l'autre", async () => {
    let running = 0;
    let overlap = false;
    await new Promise<void>((r) => server.close(() => r()));
    server = createShareServer({
      token: TOKEN,
      bundle: new Uint8Array(),
      onJournal: async () => {
        running++;
        if (running > 1) overlap = true;
        await new Promise((r) => setTimeout(r, 30));
        running--;
        return "ok";
      },
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const all = await Promise.all([upload("1"), upload("2"), upload("3")]);
    expect(all.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(overlap).toBe(false);
  });

  it("trop gros → 413", async () => {
    const res = await upload("x".repeat(MAX_UPLOAD + 1)).catch((e: unknown) => e);
    // 413, ou connexion coupée par le serveur avant la fin de l'envoi.
    if (res instanceof Response) expect(res.status).toBe(413);
    else expect(res).toBeInstanceOf(Error);
    expect(received).toEqual([]);
  });
});
