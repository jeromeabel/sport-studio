import { join } from "node:path";
import { compileToDisk } from "../node/compile-disk.ts";
import { loadConfig } from "../node/config.ts";
import {
  BUNDLE_NAME,
  findPhoneDownload,
  PHONE_SUBDIR,
  realGio,
  sendToPhone,
} from "../node/phone.ts";
import { publishVersion } from "../node/publish-version.ts";

const root = process.cwd();
try {
  const config = await loadConfig(root);
  const now = new Date();
  const compiled = await compileToDisk(root, now);
  if (!compiled.ok) {
    for (const e of compiled.errors) console.error(e);
    console.error("compilation refusée : rien envoyé");
    process.exit(1);
  }
  console.log(`${compiled.path} : ${compiled.count} fichiers`);
  const download = await findPhoneDownload(realGio, config.phoneDir);
  if (!download) {
    console.error("Téléphone introuvable (branché, déverrouillé, en « transfert de fichiers » ?).");
    console.error(`Copie à la main : ${compiled.path} → Download/${PHONE_SUBDIR}/ du téléphone,`);
    console.error("ou `pnpm share` par le wifi.");
    process.exit(1);
  }
  const dest = await sendToPhone(realGio, download, join(root, "data", "build", BUNDLE_NAME));
  console.log(`envoyé : ${decodeURI(dest)}`);
  if (await publishVersion(root, now.toISOString())) {
    console.log("date des données en ligne : le téléphone saura qu'il faut importer");
  } else {
    console.error("date des données pas mise en ligne : le téléphone ne préviendra pas cette fois");
  }
  console.log("Sur le téléphone : Sport Studio → Paramètres → Données → Importer.");
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
}
