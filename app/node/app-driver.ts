/** Pilotage de l'appli par Playwright, partagé par `pnpm captures` et `pnpm pdf`. */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "playwright";
import { createServer } from "vite";
import { compileBundleZip } from "./bundle-zip.ts";

/** Bundle de démo (studio fictif), ou fichier `--bundle`, ou `data/build/bundle.zip`. */
export async function loadBundleZip(o: {
  demo: boolean;
  bundle?: string;
  root: string;
  demoDate: string;
}): Promise<Uint8Array> {
  if (o.demo) {
    const r = await compileBundleZip(
      join(o.root, "app/demo/studio"),
      o.demoDate.slice(0, 10),
      new Date(o.demoDate).toISOString(),
    );
    if (!("zip" in r)) throw new Error(`bundle de démo invalide :\n${r.errors.join("\n")}`);
    return r.zip;
  }
  const path = o.bundle ?? join(o.root, "data/build/bundle.zip");
  return readFile(path).then(
    (b) => new Uint8Array(b),
    () => {
      throw new Error(`bundle introuvable : ${path} (lancer pnpm compile, ou --demo)`);
    },
  );
}

/** Adresse de l'appli : `url` donnée, sinon un serveur Vite local (à fermer avec `close`). */
export async function startApp(
  url?: string,
): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  if (url) return { baseUrl: url, close: async () => {} };
  const server = await createServer({
    logLevel: "warn",
    server: { port: 5174, strictPort: false },
  });
  await server.listen();
  const baseUrl = server.resolvedUrls?.local[0];
  if (!baseUrl) throw new Error("serveur Vite sans adresse locale");
  return { baseUrl, close: () => server.close() };
}

/** Routeur en mode hash : la route vit après « # ». */
export const hashUrl = (baseUrl: string, path: string): string =>
  `${new URL(baseUrl).href}#${path}`;

/** Importe un bundle par l'écran Données ; `onReceived` s'exécute avant la confirmation éventuelle. */
export async function importInPage(
  page: Page,
  url: (p: string) => string,
  zip: Uint8Array,
  onReceived?: () => Promise<void>,
): Promise<void> {
  await page.goto(url("/parametres/donnees"));
  // Par chemin, pas par buffer : Playwright refuse un buffer de plus de 50 Mo. Le fichier
  // n'est effacé qu'après l'import : le navigateur peut le lire plus tard.
  const dir = await mkdtemp(join(tmpdir(), "sport-studio-bundle-"));
  try {
    const file = join(dir, "bundle.zip");
    await writeFile(file, zip);
    await page.getByTestId("file-input").setInputFiles(file);
    // Le bouton Importer applique directement ; la confirmation n'existe que pour un fichier
    // reçu par Partager (share target).
    const confirm = page.getByTestId("confirm-import");
    if (await confirm.isVisible()) {
      await onReceived?.();
      await confirm.click();
    }
    await page.getByTestId("import-reply").locator("> *").first().waitFor({ timeout: 30000 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
