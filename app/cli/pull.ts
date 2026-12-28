import { loadConfig } from "../node/config.ts";
import { findPhoneDownload, realGio } from "../node/phone.ts";
import { pullJournals } from "../node/pull.ts";

const root = process.cwd();
try {
  const config = await loadConfig(root);
  const download = await findPhoneDownload(realGio, config.phoneDir);
  if (!download) {
    console.error("Téléphone introuvable (branché, déverrouillé, en « transfert de fichiers » ?).");
    console.error(
      "Copie à la main : Download/journal-*.json du téléphone → déposer via `pnpm share`.",
    );
    process.exit(1);
  }
  const results = await pullJournals(root, realGio, download);
  if (results.length === 0) {
    console.log(
      "Aucun journal-*.json dans Download/ du téléphone (Paramètres → Journal → Exporter).",
    );
  }
  for (const r of results) {
    if (r.ok) console.log(`${r.name} : ${r.message}`);
    else console.error(`${r.name} : refusé, rien d'écrit (${r.message})`);
  }
  if (results.some((r) => !r.ok)) process.exitCode = 1;
  else if (results.length)
    console.log("data/journal/ à jour. Les fichiers restent sur le téléphone.");
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
}
