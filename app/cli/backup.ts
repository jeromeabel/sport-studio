import { backupData } from "../node/backup.ts";
import { CONFIG_FILE, loadConfig } from "../node/config.ts";

const root = process.cwd();
try {
  const { backupDir } = await loadConfig(root);
  if (!backupDir) {
    console.error(
      `backupDir absent : créer ${CONFIG_FILE} avec {"backupDir": "/chemin/du/disque"}`,
    );
    process.exit(1);
  }
  console.log(`sauvegardé : ${await backupData(root, backupDir, new Date())}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  console.error("sauvegarde refusée");
  process.exit(1);
}
