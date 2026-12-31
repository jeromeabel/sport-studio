import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import QRCode from "qrcode";
import { compileToDisk } from "../node/compile-disk.ts";
import { loadConfig } from "../node/config.ts";
import { importJournal, importSummary } from "../node/journal-import.ts";
import { publishVersion } from "../node/publish-version.ts";
import { createShareServer } from "../node/share.ts";

const IDLE_MS = 15 * 60 * 1000;

/** Première IPv4 privée du réseau local (jamais 0.0.0.0 : on n'écoute que là). */
function lanAddress(): string | null {
  const all = Object.values(networkInterfaces()).flat();
  const v4 = all.filter((a) => a && a.family === "IPv4" && !a.internal).map((a) => a!.address);
  return v4.find((a) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a)) ?? null;
}

const root = process.cwd();
try {
  const config = await loadConfig(root);
  const now = new Date();
  const compiled = await compileToDisk(root, now);
  if (!compiled.ok) {
    for (const e of compiled.errors) console.error(e);
    console.error("compilation refusée : rien partagé");
    process.exit(1);
  }
  const host = lanAddress();
  if (!host) {
    console.error("Pas de réseau local (wifi) détecté. Utiliser `pnpm send` par USB.");
    process.exit(1);
  }
  const token = randomBytes(16).toString("hex");
  const port = config.sharePort ?? 8765;
  /** Une fois suffit : le même bundle est servi jusqu'à l'arrêt. */
  let publishing = false;
  const publish = async () => {
    if (publishing) return;
    publishing = true;
    const online = await publishVersion(root, now.toISOString());
    publishing = online;
    console.log(
      online
        ? "date des données en ligne"
        : "date des données pas mise en ligne : le téléphone ne préviendra pas cette fois",
    );
  };
  const server = createShareServer({
    onBundle: () => void publish(),
    token,
    bundle: await readFile(join(root, compiled.path)),
    onJournal: async (text) => {
      const summary = importSummary(await importJournal(root, text));
      console.log(`journal reçu : ${summary}`);
      return summary;
    },
  });
  let timer = setTimeout(() => stop("15 min sans échange"), IDLE_MS);
  server.on("request", () => {
    clearTimeout(timer);
    timer = setTimeout(() => stop("15 min sans échange"), IDLE_MS);
  });
  function stop(why: string) {
    console.log(`arrêt (${why})`);
    server.close();
    server.closeAllConnections();
    clearTimeout(timer);
  }
  process.on("SIGINT", () => stop("Ctrl-C"));
  server.listen(port, host, async () => {
    const url = `http://${host}:${port}/${token}/`;
    console.log(await QRCode.toString(url, { type: "terminal", small: true }));
    console.log(`Ouvrir sur le téléphone (même wifi) : ${url}`);
    console.log("Ctrl-C pour arrêter ; arrêt seul après 15 min sans échange.");
  });
  server.on("error", (e) => {
    console.error(`serveur : ${e.message}`);
    process.exit(1);
  });
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
