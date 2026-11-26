// @vitest-environment node
// Exception documentée aux tests web en jsdom : Request, FormData et Blob natifs de Node.
import { describe, expect, test } from "vitest";
import { handleShareTarget, takeSharedBundle } from "./share-target";

function fakeCaches() {
  const store = new Map<string, Response>();
  return {
    async open() {
      return {
        put: async (key: string, res: Response) => void store.set(key, res),
        match: async (key: string) => store.get(key)?.clone(),
        delete: async (key: string) => store.delete(key),
      };
    },
  } as unknown as Pick<CacheStorage, "open">;
}

const post = (fd: FormData) =>
  new Request("https://x/sport-studio/share-target", { method: "POST", body: fd });

describe("share-target", () => {
  test("POST avec fichier : mis en cache, redirection 303 vers l'import", async () => {
    const caches = fakeCaches();
    const fd = new FormData();
    fd.append("bundle", new Blob([new Uint8Array([1, 2])]), "bundle.zip");
    const res = await handleShareTarget(post(fd), caches);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://x/sport-studio/#/donnees?shared=1");
    expect((await takeSharedBundle(caches))?.size).toBe(2);
    expect(await takeSharedBundle(caches)).toBeNull();
  });

  test("POST sans fichier : shared=0, rien en cache", async () => {
    const caches = fakeCaches();
    const res = await handleShareTarget(post(new FormData()), caches);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://x/sport-studio/#/donnees?shared=0");
    expect(await takeSharedBundle(caches)).toBeNull();
  });
});
