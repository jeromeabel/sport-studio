// pnpm exo:generer — postures du suivi générées par l'API Gemini, relues sur planche, puis posées.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  appendFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import {
  addPosture,
  checkItem,
  estimate,
  MODELS,
  parsePending,
  pickPostures,
  promptParts,
  syncWithSuivi,
  type ModelChoice,
  type PostureItem,
} from "../domain/posture-gen.ts";
import { ImageError } from "../domain/posture-bg.ts";
import { exoImage } from "../node/exo-image.ts";
import { archiveReplaced } from "../node/posture-archive.ts";
import {
  apiKey,
  buildRequest,
  createBatch,
  generate,
  getBatch,
  type ImageOut,
} from "../node/gemini-image.ts";

const ROOT = process.cwd();
const SUIVI = join(ROOT, "data/travail/postures-a-generer.md");
const LOTS = join(ROOT, "data/travail/generees");
const DEPENSES = join(LOTS, "depenses.tsv");
/** Référence de style : la posture en couleur, gardée à part par `postures:encre` une fois convertie. */
const STYLE_ORIGINAL = "data/archives/postures-couleur/renfo-pompe.png";
const STYLE = existsSync(join(ROOT, STYLE_ORIGINAL))
  ? STYLE_ORIGINAL
  : "data/catalogue/renfo-pompe.png";
const MAX = 200;

type Etat = "attente" | "generee" | "posee" | "rejetee" | "refusee" | "erreur" | "retiree";
type LotItem = PostureItem & { etat: Etat; raison?: string };
type Lot = { id: string; modele: ModelChoice; style: string; batch?: string; items: LotItem[] };

const USAGE = `usage : pnpm exo:generer <commande>
  liste [--max N]                         postures à faire (hors lots en cours)
  envoyer [--max N | --seulement clé,clé] [--modele lite|flash] [--direct] [--style png] [--oui]
                                          sans --oui : liste et coût seulement ;
                                          --seulement : ces postures (slug-n), même d'un ancien lot
  suivre [lot]                            état d'un lot ; terminé → images + planche
  poser <lot> [--sauf 2,5]                pose les images gardées (exo:image, note, case cochée)
  refaire <lot> [2,5] [--modele flash] [--oui]
                                          regénère en direct les rejetées / refusées (ou les numéros donnés),
                                          texte et modèle relus dans le suivi ; case retirée (- [-]) → sautée
  planche <lot>                           refait les planches (modèle | générée), sans appel
  depenses                                total estimé des appels payés`;

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
}
function bool(args: string[], name: string): boolean {
  const i = args.indexOf(name);
  if (i !== -1) args.splice(i, 1);
  return i !== -1;
}
const usd = (n: number) => `${n.toFixed(2)} $`;
const lotDir = (id: string) => join(LOTS, id);
const readLot = (id: string): Lot => {
  const f = join(lotDir(id), "lot.json");
  if (!existsSync(f)) throw new Error(`lot introuvable : ${id}`);
  return JSON.parse(readFileSync(f, "utf8")) as Lot;
};
const writeLot = (lot: Lot) =>
  writeFileSync(join(lotDir(lot.id), "lot.json"), JSON.stringify(lot, null, 2) + "\n");
const lots = (): Lot[] =>
  existsSync(LOTS)
    ? readdirSync(LOTS)
        .filter((d) => existsSync(join(LOTS, d, "lot.json")))
        .sort()
        .map(readLot)
    : [];

/** Postures non cochées, hors celles d'un lot (une posture posée est cochée, une rejetée reste à son lot). */
function todo(): PostureItem[] {
  const taken = new Set(lots().flatMap((l) => l.items.map((i) => i.key)));
  return parsePending(readFileSync(SUIVI, "utf8")).filter((i) => !i.done && !taken.has(i.key));
}

/** Clés d'un lot envoyé dont le résultat n'est pas encore relevé : les renvoyer les paierait deux fois. */
const waiting = () =>
  new Set(
    lots()
      .filter((l) => l.batch)
      .flatMap((l) => l.items.filter((i) => i.etat === "attente").map((i) => i.key)),
  );

/** Note de l'exercice (chemin absolu), ou `undefined`. */
const notePath = (slug: string): string | undefined =>
  [join(ROOT, "data/catalogue", `${slug}.md`), join(ROOT, "catalogue", `${slug}.md`)].find(
    existsSync,
  );

function depense(lot: string, modele: ModelChoice, n: number, batch: boolean) {
  mkdirSync(LOTS, { recursive: true });
  if (!existsSync(DEPENSES))
    writeFileSync(DEPENSES, "date\tlot\tmodele\timages\tmode\tusd_estime\n");
  const date = new Date().toISOString().slice(0, 16);
  appendFileSync(
    DEPENSES,
    `${date}\t${lot}\t${MODELS[modele].id}\t${n}\t${batch ? "lot" : "direct"}\t${estimate(modele, n, batch).toFixed(4)}\n`,
  );
}

function request(item: PostureItem, style: string) {
  const model = item.model ? readFileSync(join(ROOT, item.model)) : null;
  return buildRequest(promptParts(item), readFileSync(join(ROOT, style)), model);
}

/** Image reçue → `<lot>/<clé>.png` (PNG via ImageMagick). */
function save(lot: Lot, item: LotItem, out: ImageOut) {
  if ("error" in out) {
    item.etat = "erreur";
    item.raison = out.error;
    return;
  }
  const dir = lotDir(lot.id);
  const raw = join(dir, `${item.key}.recu`);
  writeFileSync(raw, out.bytes);
  execFileSync("magick", [raw, join(dir, `${item.key}.png`)]);
  rmSync(raw);
  item.etat = "generee";
  delete item.raison;
}

/**
 * Planches numérotées pour la relecture : par posture, l'image modèle (ou une case vide « sans
 * modèle ») puis l'image générée ; 12 postures par planche (`planche-1.png`, …).
 */
function planche(lot: Lot) {
  const dir = lotDir(lot.id);
  for (const f of readdirSync(dir)) if (/^planche(-\d+)?\.png$/.test(f)) rmSync(join(dir, f));
  const shown = lot.items
    .map((it, i) => ({ it, n: i + 1 }))
    .filter(({ it }) => existsSync(join(dir, `${it.key}.png`)) && it.etat !== "posee");
  for (let page = 0; page * 12 < shown.length; page++) {
    const args = shown
      .slice(page * 12, page * 12 + 12)
      .flatMap(({ it, n }) => [
        "-label",
        it.model ? `${n} · modèle` : `${n} · sans modèle`,
        it.model ? join(ROOT, it.model) : "xc:#eeeeee",
        "-label",
        `${n} · ${it.key}`,
        join(dir, `${it.key}.png`),
      ]);
    const out = join(dir, `planche-${page + 1}.png`);
    execFileSync("magick", [
      "montage",
      ...args,
      "-resize",
      "260x260",
      "-geometry",
      "260x260+6+6",
      "-tile",
      "6x",
      "-pointsize",
      "13",
      out,
    ]);
    console.log(`planche : ${out}`);
  }
}

async function direct(lot: Lot, items: LotItem[], modele: ModelChoice) {
  const key = apiKey(ROOT);
  for (const item of items) {
    process.stdout.write(`${item.key} … `);
    let out: ImageOut;
    try {
      out = await generate(key, MODELS[modele].id, request(item, lot.style));
    } catch (e) {
      out = { error: e instanceof Error ? e.message : String(e) };
    }
    if (!("error" in out) || !out.error.startsWith("API ")) depense(lot.id, modele, 1, false);
    save(lot, item, out);
    writeLot(lot);
    console.log(item.etat === "generee" ? "ok" : `erreur : ${item.raison}`);
    if (item.raison?.startsWith("API 429")) break;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args.shift();

  if (cmd === "liste") {
    const max = Number(flag(args, "--max") ?? 20);
    const all = todo();
    console.log(`${all.length} postures à faire`);
    for (const i of all.slice(0, max))
      console.log(`  l.${i.line}  ${i.key}  ${i.label}${i.model ? "" : "  (sans modèle)"}`);
    return;
  }

  if (cmd === "envoyer") {
    const only = args.includes("--seulement") ? (flag(args, "--seulement") ?? "") : undefined;
    const keys = only?.split(",").filter(Boolean);
    if (keys && (!keys.length || only!.startsWith("--")))
      throw new Error("--seulement : donner des clés (slug-n,slug-n)");
    if (keys && args.includes("--max")) throw new Error("--seulement ou --max, pas les deux");
    const max = Number(flag(args, "--max") ?? 20);
    const modele = (flag(args, "--modele") ?? "lite") as ModelChoice;
    const style = flag(args, "--style") ?? STYLE;
    const isDirect = bool(args, "--direct");
    const oui = bool(args, "--oui");
    if (!MODELS[modele]) throw new Error(`modèle inconnu : ${modele} (lite ou flash)`);
    if (!(max > 0 && max <= MAX)) throw new Error(`--max entre 1 et ${MAX}`);
    if (!existsSync(join(ROOT, style))) throw new Error(`style introuvable : ${style}`);
    const items = keys
      ? pickPostures(parsePending(readFileSync(SUIVI, "utf8")), keys, waiting())
      : todo().slice(0, max);
    if (items.length > MAX) throw new Error(`${MAX} postures au plus par envoi`);
    if (!items.length) return console.log("rien à faire");
    for (const i of items) console.log(`  l.${i.line}  ${i.key}  ${i.label}`);
    const lost = items.filter((i) => i.model && !existsSync(join(ROOT, i.model)));
    if (lost.length)
      throw new Error(lost.map((i) => `${i.key} : modèle introuvable ${i.model}`).join("\n"));
    for (const slug of new Set(items.map((i) => i.slug)))
      if (!notePath(slug)) console.log(`note à créer avant de poser : ${slug}`);
    const cost = estimate(modele, items.length, !isDirect);
    console.log(
      `${items.length} images · ${MODELS[modele].id} · ${isDirect ? "direct" : "lot (moitié prix, rendu ≤ 24 h)"} · ~${usd(cost)} (hors essais refaits)`,
    );
    if (!oui) return console.log("rien envoyé : ajouter --oui pour lancer");
    const id = new Date()
      .toISOString()
      .slice(0, 16)
      .replace(/[-:T]/g, "")
      .replace(/^(\d{8})/, "$1-");
    mkdirSync(lotDir(id), { recursive: true });
    const lot: Lot = { id, modele, style, items: items.map((i) => ({ ...i, etat: "attente" })) };
    writeLot(lot);
    if (isDirect) {
      await direct(lot, lot.items, modele);
      planche(lot);
    } else {
      lot.batch = await createBatch(
        apiKey(ROOT),
        MODELS[modele].id,
        `postures-${id}`,
        lot.items.map((i) => ({ key: i.key, request: request(i, style) })),
      );
      writeLot(lot);
      depense(id, modele, items.length, true);
      console.log(`lot ${id} envoyé (${lot.batch}) ; suivre : pnpm exo:generer suivre ${id}`);
    }
    return;
  }

  if (cmd === "suivre") {
    const id =
      args[0] ??
      lots()
        .filter((l) => l.batch)
        .at(-1)?.id;
    if (!id) throw new Error("aucun lot");
    const lot = readLot(id);
    if (!lot.batch) return console.log(`lot ${id} : direct, rien à suivre`);
    const { state, results } = await getBatch(
      apiKey(ROOT),
      lot.batch,
      lot.items.map((i) => i.key),
    );
    console.log(`lot ${id} : ${state}`);
    if (!results) return;
    for (const item of lot.items.filter((i) => i.etat === "attente"))
      save(lot, item, results.get(item.key) ?? { error: "absente du résultat" });
    writeLot(lot);
    const n = (e: Etat) => lot.items.filter((i) => i.etat === e).length;
    console.log(`${n("generee")} générées, ${n("erreur")} en erreur`);
    planche(lot);
    return;
  }

  if (cmd === "poser") {
    const sauf = new Set((flag(args, "--sauf") ?? "").split(",").filter(Boolean).map(Number));
    const lot = readLot(args[0] ?? "");
    const open = new Set(
      parsePending(readFileSync(SUIVI, "utf8"))
        .filter((p) => !p.done)
        .map((p) => p.key),
    );
    for (const [idx, item] of lot.items.entries()) {
      if (item.etat !== "generee") continue;
      if (!open.has(item.key)) {
        item.etat = "retiree";
        console.log(`${idx + 1} ${item.key} : retirée du suivi, pas posée`);
        continue;
      }
      if (sauf.has(idx + 1)) {
        item.etat = "rejetee";
        continue;
      }
      const note = notePath(item.slug);
      if (!note) {
        console.log(
          `${idx + 1} ${item.key} : note introuvable, pas posée (la créer, puis relancer)`,
        );
        continue;
      }
      try {
        const image = item.n > 1 ? `${item.slug}-${item.n}.png` : `${item.slug}.png`;
        const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
        for (const path of archiveReplaced(ROOT, image, day))
          console.log(`  ancienne image gardée : ${path}`);
        const r = await exoImage(
          ROOT,
          join(lotDir(lot.id), `${item.key}.png`),
          item.slug,
          item.n > 1 ? item.n : undefined,
          {
            couleur: true,
          },
        );
        writeFileSync(
          note,
          addPosture(readFileSync(note, "utf8"), item.slug, basename(r.path), item.label),
        );
        const md = readFileSync(SUIVI, "utf8");
        const line = parsePending(md).find((p) => p.key === item.key && !p.done)?.line;
        if (line) writeFileSync(SUIVI, checkItem(md, line));
        item.etat = "posee";
        console.log(
          `${idx + 1} ${item.key} : ${r.path}${r.notes.length ? ` (${r.notes.join(" ; ")})` : ""}`,
        );
      } catch (e) {
        if (!(e instanceof ImageError)) throw e;
        item.etat = "refusee";
        item.raison = e.message;
        console.log(`${idx + 1} ${item.key} : refusée — ${e.message}`);
      }
      writeLot(lot);
    }
    writeLot(lot);
    const rest = lot.items.filter((i) => ["rejetee", "refusee", "erreur"].includes(i.etat));
    if (rest.length)
      console.log(
        `à refaire : ${rest.map((i) => lot.items.indexOf(i) + 1).join(",")} (pnpm exo:generer refaire ${lot.id})`,
      );
    return;
  }

  if (cmd === "refaire") {
    const modele = (flag(args, "--modele") ?? "flash") as ModelChoice;
    const oui = bool(args, "--oui");
    const lot = readLot(args[0] ?? "");
    const nums = (args[1] ?? "").split(",").filter(Boolean).map(Number);
    let items = nums.length
      ? nums.map((n) => lot.items[n - 1]).filter((i): i is LotItem => !!i && i.etat !== "posee")
      : lot.items.filter((i) => ["rejetee", "refusee", "erreur"].includes(i.etat));
    const { keep, retired } = syncWithSuivi(items, parsePending(readFileSync(SUIVI, "utf8")));
    for (const i of retired) {
      i.etat = "retiree";
      console.log(`  ${lot.items.indexOf(i) + 1} ${i.key} — retirée du suivi, sautée`);
    }
    for (const k of keep) lot.items[lot.items.findIndex((i) => i.key === k.key)] = k;
    if (retired.length) writeLot(lot);
    items = keep;
    if (!items.length) return console.log("rien à refaire");
    for (const i of items)
      console.log(`  ${lot.items.indexOf(i) + 1} ${i.key}${i.raison ? ` — ${i.raison}` : ""}`);
    console.log(
      `${items.length} images · ${MODELS[modele].id} · direct · ~${usd(estimate(modele, items.length, false))}`,
    );
    if (!oui) return console.log("rien envoyé : ajouter --oui pour lancer");
    await direct(lot, items, modele);
    planche(lot);
    return;
  }

  if (cmd === "planche") {
    planche(readLot(args[0] ?? ""));
    return;
  }

  if (cmd === "depenses") {
    if (!existsSync(DEPENSES)) return console.log("aucune dépense");
    const rows = readFileSync(DEPENSES, "utf8").trim().split("\n").slice(1);
    const total = rows.reduce((s, r) => s + Number(r.split("\t")[5]), 0);
    console.log(
      `${rows.length} appels ou lots · ~${usd(total)} estimés (le vrai montant : console Google Cloud)`,
    );
    return;
  }

  console.error(USAGE);
  process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
