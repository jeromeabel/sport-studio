/**
 * Fiches du jour (A4 portrait, un fichier par jour prévu), fiches séance et calendriers mensuels
 * (A4 paysage) en PDF, via les vues d'impression de l'appli.
 *
 *   pnpm pdf                  bundle réel compilé en mémoire, date du jour
 *   pnpm pdf --demo           studio fictif (app/demo/studio), lundi 2026-11-30
 *   pnpm pdf --semaine 2 --date 2026-12-03 --bundle chemin.zip --url http://127.0.0.1:4173/sport-studio/
 *
 * Sortie : data/pdf/ (data/pdf/demo/ avec --demo), gitignoré : les PDF montrent des données perso.
 */
import { unzipSync } from "fflate";
import { mkdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser, type Page } from "playwright";
import { BundleSchema } from "../domain/bundle.ts";
import { programmeWeek } from "../domain/week.ts";
import { hashUrl, importInPage, loadBundleZip, startApp } from "../node/app-driver.ts";
import { compileBundleZip } from "../node/bundle-zip.ts";
import { localDate } from "../node/compile-disk.ts";
import { pdfNames } from "../node/pdf-names.ts";
import { programmeMonths } from "../domain/print.ts";
import { DAYS, type Day } from "../domain/schema.ts";

const DEMO_DATE = "2026-11-30T09:00:00"; // lundi, semaine 1 du programme de démonstration

const { values: args } = parseArgs({
  options: {
    demo: { type: "boolean", default: false },
    bundle: { type: "string" },
    date: { type: "string" },
    semaine: { type: "string" },
    url: { type: "string" },
  },
});

const root = process.cwd();
const clockTime = new Date(args.date ?? (args.demo ? DEMO_DATE : Date.now()));
if (args.date !== undefined && !/^\d{4}-\d{2}-\d{2}/.test(args.date)) {
  throw new Error(`--date : AAAA-MM-JJ attendu (reçu « ${args.date} »)`);
}
const date = args.date?.slice(0, 10) ?? localDate(clockTime);
const outDir = join(root, "data/pdf", args.demo ? "demo" : "");

async function loadZip(): Promise<Uint8Array> {
  if (args.demo || args.bundle) {
    return loadBundleZip({ demo: args.demo, bundle: args.bundle, root, demoDate: DEMO_DATE });
  }
  const r = await compileBundleZip(root, date, new Date().toISOString());
  if (!("zip" in r)) throw new Error(`notes invalides :\n${r.errors.join("\n")}`);
  return r.zip;
}

/** Attend que toutes les postures attendues soient chargées avant d'imprimer. */
async function waitForPrintRoot(page: Page): Promise<void> {
  await page.getByTestId("print-root").waitFor({ timeout: 10_000 });
  await page
    .waitForFunction(
      () => {
        const expected = Number(
          document
            .querySelector("[data-testid=print-root]")
            ?.getAttribute("data-images-expected") ?? 0,
        );
        const imgs = [...document.querySelectorAll<HTMLImageElement>("img[data-posture]")];
        return imgs.length >= expected && imgs.every((i) => i.complete);
      },
      undefined,
      { timeout: 15_000 },
    )
    .catch(async () => {
      const { expected, loaded } = await page.evaluate(() => ({
        expected:
          document
            .querySelector("[data-testid=print-root]")
            ?.getAttribute("data-images-expected") ?? "0",
        loaded: document.querySelectorAll("img[data-posture]").length,
      }));
      throw new Error(
        `postures manquantes : ${loaded}/${expected} chargées après 15 s (image absente du bundle importé ?)`,
      );
    });
}

const zip = await loadZip();
const files = unzipSync(zip);
const programme = BundleSchema.shape.programme.parse(
  JSON.parse(new TextDecoder().decode(files["programme.json"])),
);
const requested = args.semaine === undefined ? null : Number(args.semaine);
if (requested !== null && !Number.isInteger(requested))
  throw new Error("--semaine : entier attendu");
if (requested !== null && programme && (requested < 1 || requested > programme.weeks)) {
  throw new Error(`--semaine : entre 1 et ${programme.weeks} attendu (reçu ${requested})`);
}
const week = programme ? (requested ?? programmeWeek(programme, date).week) : null;
const months = programme ? programmeMonths(programme) : [];

const app = await startApp(args.url);
const errors: string[] = [];
const written: string[] = [];
let browser: Browser | undefined;
let failure: unknown;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({
    colorScheme: "light",
    locale: "fr-FR",
    timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const page = await context.newPage();
  await page.clock.install({ time: clockTime });
  page.on("pageerror", (e) => errors.push(e.message));

  const url = (p: string) => hashUrl(app.baseUrl, p);
  await importInPage(page, url, zip);
  await mkdir(outDir, { recursive: true });

  // Jours qui ont une fiche : la vue d'ensemble les liste ; sans programme, aucun fichier de jour.
  let days: Day[] = [];
  if (week !== null) {
    await page.goto(url(`/imprimer/jour?semaine=${week}`));
    await page.getByTestId("print-root").waitFor({ timeout: 10_000 });
    const listed = (await page.getByTestId("print-root").getAttribute("data-days")) ?? "";
    days = DAYS.filter((d) => listed.split(",").includes(d));
  }
  const names = pdfNames({ date, week, months, days });

  const views: { path: string; file: string }[] = [
    ...days.map((d) => ({ path: `/imprimer/jour/${d}?semaine=${week}`, file: names.days[d]! })),
    {
      path: `/imprimer/seances${week === null ? "" : `?semaine=${week}`}`,
      file: names.seances,
    },
    ...months.map((m) => ({ path: `/imprimer/mois/${m}`, file: names.months[m]! })),
  ];
  for (const v of views) {
    await page.goto(url(v.path));
    await waitForPrintRoot(page);
    await page.emulateMedia({ media: "print" });
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    await writeFile(join(outDir, v.file), pdf);
    written.push(join(outDir, v.file));
    await page.emulateMedia({ media: "screen" });
  }
} catch (e) {
  failure = e;
} finally {
  await browser?.close().catch(() => {});
  await app.close().catch(() => {});
}

for (const f of written) console.log(relative(root, f));
for (const e of errors) console.error(`erreur JS : ${e}`);
if (failure) console.error(failure instanceof Error ? failure.message : String(failure));
if (failure || errors.length > 0) process.exit(1);
