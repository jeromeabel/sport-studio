import { spawn } from "node:child_process";
import { copyFile, readdir } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { buildRetours, retoursServer, retoursSummary } from "../node/retours.ts";

const USAGE = `usage : pnpm retours [dossier]                 ouvrir et répondre (réponses enregistrées seules)
        pnpm retours creer [dossier]           questions.json → index.html
        pnpm retours lire [dossier] [fichier]  résumé des réponses (fichier : réponses téléchargées)
dossier : nom sous data/retours/, le plus récent par défaut`;

const root = process.cwd();
const args = process.argv.slice(2);
const command = args[0] === "creer" || args[0] === "lire" ? args.shift()! : "ouvrir";

async function folder(name: string | undefined): Promise<string> {
  const base = join(root, "data/retours");
  if (name) return name.includes("/") ? resolve(root, name) : join(base, name);
  const last = (await readdir(base, { withFileTypes: true }).catch(() => []))
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()
    .at(-1);
  if (!last) throw new Error("aucun document dans data/retours/");
  return join(base, last);
}

try {
  if (args.some((a) => a.startsWith("-")) || args.length > (command === "lire" ? 2 : 1))
    throw new Error(USAGE);
  const dir = await folder(args[0]);
  if (command === "lire") {
    if (args[1]) await copyFile(resolve(root, args[1]), join(dir, "reponses.json"));
    const { lines, unknown } = await retoursSummary(dir);
    console.log(lines.join("\n"));
    for (const u of unknown) console.error(u);
    if (unknown.length > 0) process.exitCode = 1;
  } else {
    const html = await buildRetours(root, dir);
    console.log(html);
    if (command === "ouvrir") {
      const server = retoursServer(dir);
      server.listen(0, "127.0.0.1", () => {
        const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
        console.log(`${url}\nréponses : ${join(dir, "reponses.json")} · Ctrl+C pour finir`);
        spawn("xdg-open", [url], { stdio: "ignore", detached: true })
          .on("error", () => {})
          .unref();
      });
    }
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
