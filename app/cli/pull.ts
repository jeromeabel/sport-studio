import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../node/config";
import { importJournal, importSummary } from "../node/journal-import";
import { copyFromPhone, findPhoneDownload, listJournalExports, realGio } from "../node/phone";

const root = process.cwd();
let tmp: string | null = null;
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
  const files = await listJournalExports(realGio, download);
  if (files.length === 0) {
    console.log(
      "Aucun journal-*.json dans Download/ du téléphone (Données → Exporter le journal).",
    );
    process.exit(0);
  }
  tmp = await mkdtemp(join(tmpdir(), "sport-pull-"));
  for (const f of files) {
    const local = join(tmp, f.name);
    await copyFromPhone(realGio, f.uri, local);
    const r = await importJournal(root, await readFile(local, "utf8"));
    console.log(`${f.name} : ${importSummary(r)}`);
  }
  console.log("data/journal/ à jour. Les fichiers restent sur le téléphone.");
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
} finally {
  if (tmp) await rm(tmp, { recursive: true, force: true });
}
