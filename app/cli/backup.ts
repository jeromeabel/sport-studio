import { homedir } from "node:os";
import { runBackup } from "../node/backup.ts";
import { CONFIG_FILE, loadConfig } from "../node/config.ts";

const root = process.cwd();
try {
  const { backupDir } = await loadConfig(root);
  const { path, byDefault } = await runBackup(root, {
    backupDir,
    home: homedir(),
    now: new Date(),
  });
  console.log(`sauvegardé : ${path}`);
  if (byDefault) {
    console.log("Attention : l'archive est sur le même disque que data/.");
    console.log(`Pour un disque externe : {"backupDir": "/chemin/du/disque"} dans ${CONFIG_FILE}`);
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  console.error("sauvegarde refusée");
  process.exit(1);
}
