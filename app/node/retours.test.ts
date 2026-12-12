import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { buildRetours, retoursServer, retoursSummary } from "./retours.ts";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "retours-"));
  await writeFile(
    join(dir, "questions.json"),
    JSON.stringify({
      title: "Essai",
      date: "2026-01-02",
      items: [{ id: "a", question: "Ça va ?", images: [{ src: "./x.png" }] }],
    }),
  );
  await writeFile(join(dir, "x.png"), "png");
});
afterEach(() => rm(dir, { recursive: true }));

test("page autonome, image incluse ; image absente refusée", async () => {
  expect(await readFile(await buildRetours(dir, dir), "utf8")).toContain(
    "data:image/png;base64,cG5n",
  );
  await rm(join(dir, "x.png"));
  await expect(buildRetours(dir, dir)).rejects.toThrow("image introuvable : ./x.png");
});

test("réponses écrites depuis la page seulement, puis résumées", async () => {
  await buildRetours(dir, dir);
  await expect(retoursSummary(dir)).rejects.toThrow("pas encore de réponses");
  const server = retoursServer(dir);
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const post = (origin: string, body: unknown) =>
      fetch(`${base}/reponses.json`, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify(body),
      }).then((r) => r.status);
    const good = { savedAt: "x", answers: [{ id: "a", choice: ["corriger"], note: "plus grand" }] };
    expect((await fetch(`${base}/`)).status).toBe(200);
    expect((await fetch(`${base}/questions.json`)).status).toBe(404);
    expect(await post("http://ailleurs.test", good)).toBe(403);
    expect(await post(base, { answers: 3 })).toBe(400);
    expect(await post(base, good)).toBe(204);
    expect(await (await fetch(`${base}/reponses.json`)).json()).toEqual(good);
  } finally {
    server.close();
  }
  expect((await retoursSummary(dir)).lines.join("\n")).toContain("À corriger · « plus grand »");
});
