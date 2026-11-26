export const SHARE_CACHE = "share-inbox";
export const SHARED_KEY = "shared-bundle";

type Caches = Pick<CacheStorage, "open">;

/** Injectable : les tests remplacent `caches` (jsdom n'a pas CacheStorage). */
export const shareDeps: { caches: () => Caches | undefined } = {
  caches: () => globalThis.caches,
};

const redirect = (request: Request, shared: 0 | 1) =>
  new Response(null, {
    status: 303,
    headers: { location: new URL(`./#/donnees?shared=${shared}`, request.url).href },
  });

/** Reçoit le POST du « Partager → Sport Studio » : garde le fichier en cache, redirige vers l'import. */
export async function handleShareTarget(request: Request, caches: Caches): Promise<Response> {
  try {
    const file = (await request.formData()).get("bundle");
    if (!(file instanceof Blob)) return redirect(request, 0);
    const cache = await caches.open(SHARE_CACHE);
    await cache.put(SHARED_KEY, new Response(file));
    return redirect(request, 1);
  } catch {
    return redirect(request, 0);
  }
}

/** Lit puis supprime le fichier partagé ; null s'il n'y en a pas. */
export async function takeSharedBundle(caches: Caches): Promise<Blob | null> {
  const cache = await caches.open(SHARE_CACHE);
  const res = await cache.match(SHARED_KEY);
  if (!res) return null;
  await cache.delete(SHARED_KEY);
  return res.blob();
}
