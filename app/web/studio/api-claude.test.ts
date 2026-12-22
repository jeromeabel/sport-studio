import { afterEach, describe, expect, test, vi } from "vitest";
import { askClaude, type ClaudeLine } from "./api";

const q = { question: "Quoi ?", screen: "", profil: false };
const stream = (...chunks: Uint8Array[]) =>
  new Response(
    new ReadableStream({
      start(c) {
        chunks.forEach((x) => c.enqueue(x));
        c.close();
      },
    }),
  );
async function run(res: Response | Error, signal = new AbortController().signal) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => (res instanceof Error ? Promise.reject(res) : Promise.resolve(res))),
  );
  const lines: ClaudeLine[] = [];
  await askClaude(q, (l) => lines.push(l), signal);
  return lines;
}
afterEach(() => vi.unstubAllGlobals());

describe("askClaude", () => {
  test("recolle une ligne et un accent coupés en deux", async () => {
    const all = new TextEncoder().encode('{"text":"été"}\n{"end":true,"session":"s"}\n');
    expect(await run(stream(all.slice(0, 10), all.slice(10, 12), all.slice(12)))).toEqual([
      { text: "été" },
      { end: true, session: "s" },
    ]);
  });
  test("montre le refus du serveur", async () => {
    expect(await run(Response.json({ error: "question vide" }, { status: 400 }))).toEqual([
      { error: "question vide" },
    ]);
  });
  test("une coupure se dit, un arrêt voulu se tait", async () => {
    expect(await run(new Error("réseau"))).toHaveLength(1);
    const stopped = new AbortController();
    stopped.abort();
    expect(await run(new Error("arrêt"), stopped.signal)).toEqual([]);
  });
});
