/**
 * Captures d'écran de l'appli à 360×640 et 412×915, pour chaque thème (calme, calme-jour),
 * en sombre et en clair, pour la revue à l'œil.
 *
 *   pnpm captures            bundle réel (data/build/bundle.zip), date du jour
 *   pnpm captures --demo     studio fictif (app/demo/studio), lundi 2026-11-30
 *   pnpm captures --theme calme-jour   un seul thème
 *   pnpm captures --bundle chemin.zip --date 2026-12-01T09:00 --url http://127.0.0.1:4173/sport-studio/
 *
 * Sortie : data/captures/<horodatage>/ (gitignoré : les captures montrent des données perso),
 * avec index.html (planche écran × format) et rapport.md (débordements, cibles < 48 px, erreurs).
 */
import { unzipSync } from "fflate";
import { mkdir, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Page } from "playwright";
import { captureCombos, type CaptureCombo } from "../node/capture-combos.ts";
import { hashUrl, importInPage, loadBundleZip, startApp } from "../node/app-driver.ts";

const DEMO_DATE = "2026-11-30T09:00:00"; // lundi, semaine 1 du programme de démonstration
const MAX_PLAYER_SHOTS = 16;
const MAX_PLAYER_ACTIONS = 60;

const { values: args } = parseArgs({
  options: {
    demo: { type: "boolean", default: false },
    bundle: { type: "string" },
    date: { type: "string" },
    url: { type: "string" },
    theme: { type: "string" },
  },
});

const combos = captureCombos(args.theme);
const root = process.cwd();

const zip = await loadBundleZip({
  demo: args.demo,
  bundle: args.bundle,
  root,
  demoDate: DEMO_DATE,
});
const seances = (
  JSON.parse(new TextDecoder().decode(unzipSync(zip)["seances.json"])) as { slug: string }[]
).map((s) => s.slug);
const clockTime = new Date(args.date ?? (args.demo ? DEMO_DATE : Date.now()));

const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
const outDir = join(root, "data/captures", `${args.demo ? "demo-" : ""}${stamp}`);

const app = await startApp(args.url);
const url = (path: string) => hashUrl(app.baseUrl, path);

type Shot = { combo: string; name: string; file: string };
const shots: Shot[] = [];
const findings: string[] = [];

/** Débordement horizontal et cibles tactiles visibles de moins de 48 px. */
async function audit(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const doc = document.scrollingElement ?? document.documentElement;
    if (doc.scrollWidth > doc.clientWidth + 1) {
      out.push(`défilement horizontal (${doc.scrollWidth} px pour ${doc.clientWidth})`);
    }
    const sel = "button, a[href], [role=button], [role=radio], input, textarea, select, summary";
    const seen = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (r.width <= 2 || r.height <= 2 || style.visibility === "hidden") continue;
      // Une case dans un <label> : la cible est le label entier.
      const target = el.matches("input") && el.closest("label") ? el.closest("label")! : el;
      const t = target.getBoundingClientRect();
      if (t.width >= 48 && t.height >= 48) continue;
      const name = (el.getAttribute("aria-label") ?? el.textContent ?? el.tagName)
        .trim()
        .slice(0, 40);
      const key = `${name}|${Math.round(t.width)}×${Math.round(t.height)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(`cible < 48 px : « ${name} » ${Math.round(t.width)}×${Math.round(t.height)}`);
    }
    return out;
  });
}

async function runCombo({ theme, scheme, width, height, dir: combo }: CaptureCombo) {
  const dir = join(outDir, combo);
  await mkdir(dir, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: scheme,
    locale: "fr-FR",
    timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  await context.addInitScript(
    (prefs) => localStorage.setItem("theme", prefs),
    JSON.stringify({ name: theme, mode: "system" }),
  );
  const page = await context.newPage();
  await page.clock.install({ time: clockTime });

  const note = (msg: string) => findings.push(`- **${combo}** — ${msg}`);
  page.on("pageerror", (e) => note(`erreur JS : ${e.message}`));
  page.on("console", (m) => m.type() === "error" && note(`console : ${m.text()}`));

  let n = 0;
  const settle = async () => {
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(250);
  };
  const shot = async (name: string, fullPage = true) => {
    await settle();
    const file = join(dir, `${String(++n).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path: file, fullPage, animations: "disabled" });
    shots.push({ combo, name, file });
    for (const f of await audit(page)) note(`${name} : ${f}`);
  };
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      note(`étape « ${name} » non faite : ${(e as Error).message.split("\n")[0]}`);
    }
  };
  const go = async (path: string) => {
    await page.goto(url(path));
    await settle();
  };

  await step("accueil vide", async () => {
    await go("/");
    await shot("accueil-vide");
  });

  await step("données", async () => {
    await go("/donnees");
    await shot("donnees-vide");
    const input = page.getByTestId("file-input");
    await input.setInputFiles({
      name: "faux.zip",
      mimeType: "application/zip",
      buffer: Buffer.from("pas un zip"),
    });
    await shot("donnees-invalide");
    const cancel = page.getByTestId("cancel-import");
    if (await cancel.isVisible()) await cancel.click();
    await importInPage(page, url, zip, () => shot("donnees-recu"));
    await shot("donnees-importe");
  });

  await step("accueil", async () => {
    await go("/");
    await shot("accueil");
  });

  await step("accueil, « Plus » ouvert", async () => {
    const more = page.locator("details[data-testid=more]");
    if (!(await more.evaluate((d) => (d as HTMLDetailsElement).open))) {
      await more.locator("summary").click();
    }
    await shot("accueil-plus");
    await more.locator("summary").click(); // refermé : les passes suivantes partent du défaut
  });

  await step("programme", async () => {
    await go("/programme");
    await shot("programme");
  });

  for (const slug of seances) {
    await step(`séance ${slug}`, async () => {
      await go(`/seance/${slug}`);
      await shot(`seance-${slug}`);
    });
  }

  await step("lecteur", async () => {
    await go("/");
    let start = page.getByRole("button", { name: "Commencer", exact: true }).first();
    if (!(await start.isVisible())) {
      // Pas de séance ce jour-là : le lecteur est quand même capturé, via la 1re séance du bundle.
      if (!seances[0]) throw new Error("aucune séance dans le bundle");
      await go(`/seance/${seances[0]}`);
      start = page.getByRole("button", { name: "Commencer", exact: true }).first();
      if (!(await start.isVisible())) throw new Error("pas de « Commencer » sur la séance");
    }
    await start.click();
    await page.getByTestId("player").waitFor({ timeout: 5000 });
    await shot("lecteur-debut", false);

    const primary = page.getByTestId("primary");
    const end = page.getByTestId("end");
    const seen = new Set<string>();
    let playerShots = 0;
    let skipShown = false;
    let menuShown = false;

    for (let i = 0; i < MAX_PLAYER_ACTIONS && !(await end.isVisible()); i++) {
      const text = (await primary.isVisible()) ? ((await primary.textContent())?.trim() ?? "") : "";
      // État affiché sans les chiffres du minuteur : une capture par état nouveau.
      const state = await page.getByTestId("player").evaluate((el) => {
        const c = el.cloneNode(true) as HTMLElement;
        c.querySelector("[data-testid=timer]")?.remove();
        return c.innerText;
      });
      const key = state;
      if (!seen.has(key) && playerShots < MAX_PLAYER_SHOTS && text !== "Démarrer") {
        seen.add(key);
        playerShots++;
        await shot(`lecteur-${playerShots}`, false);

        if (!skipShown && text === "Pause") {
          skipShown = true;
          await page.getByRole("button", { name: "Passer", exact: true }).click();
          await shot("lecteur-passer", false);
          await page.getByRole("button", { name: "Douleur", exact: true }).click();
          await shot("lecteur-passer-douleur", false);
          await page.keyboard.press("Escape");
          await page.keyboard.press("Escape");
        } else if (!menuShown && skipShown) {
          menuShown = true;
          await page.getByRole("button", { name: "Imprévu" }).click();
          await shot("lecteur-menu", false);
          await page.keyboard.press("Escape");
        }
        // Échap rend le focus au bouton : l'anneau de focus clavier n'a rien à faire à l'écran.
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      }
      if (text === "Pause") await page.clock.runFor(65_000);
      else if (text) await primary.click();
      else await page.clock.runFor(1_000);
      await page.waitForTimeout(50);
    }

    if (!(await end.isVisible())) {
      await page.getByRole("button", { name: "Imprévu" }).click();
      await page.getByRole("button", { name: "Terminer", exact: true }).first().click();
      await page.getByTestId("confirm-finish").click();
      await end.waitFor({ timeout: 5000 });
    }
    await shot("fin");
    await page.getByTestId("pain-2").click();
    await page.getByTestId("note").fill("Séance de capture, tout va bien.");
    await shot("fin-remplie");
    await page.getByTestId("save").click();
    await settle();
    await shot("fin-enregistree");
  });

  await step("journal", async () => {
    await go("/journal");
    await shot("journal");
  });

  await step("données après séance", async () => {
    await go("/donnees");
    await shot("donnees-apres");
  });

  await browser.close();
  console.log(`${combo} : ${n} captures`);
}

/** Planche HTML : une ligne par écran, une colonne par format, pour comparer d'un coup d'œil. */
function sheet(): string {
  const combos = [...new Set(shots.map((s) => s.combo))];
  const names = [...new Set(shots.map((s) => s.name))];
  const cell = (combo: string, name: string) => {
    const s = shots.find((x) => x.combo === combo && x.name === name);
    if (!s) return "<td>—</td>";
    const src = relative(outDir, s.file);
    return `<td><a href="${src}"><img src="${src}" loading="lazy" alt=""></a></td>`;
  };
  return `<!doctype html><meta charset="utf-8"><title>Captures ${stamp}</title>
<style>
body{font:14px system-ui;margin:1rem;background:#888}
table{border-collapse:collapse}th,td{padding:6px;vertical-align:top}
th{position:sticky;top:0;background:#888;text-align:left}
img{width:220px;border:1px solid #000;display:block}
</style>
<table><tr><th>écran</th>${combos.map((c) => `<th>${c}</th>`).join("")}</tr>
${names.map((n) => `<tr><th>${n}</th>${combos.map((c) => cell(c, n)).join("")}</tr>`).join("\n")}
</table>`;
}

try {
  for (const combo of combos) await runCombo(combo);
  await writeFile(join(outDir, "index.html"), sheet());
  await writeFile(
    join(outDir, "rapport.md"),
    `# Captures ${stamp}\n\nBundle : ${args.demo ? "démo" : (args.bundle ?? "data/build/bundle.zip")}, ` +
      `date simulée ${clockTime.toISOString()}, ${shots.length} captures.\n\n` +
      `## À vérifier\n\n${findings.length ? findings.join("\n") : "Rien de détecté automatiquement."}\n`,
  );
  console.log(`\n${relative(root, outDir)}/index.html`);
  console.log(`${relative(root, outDir)}/rapport.md : ${findings.length} point(s) à vérifier`);
} finally {
  await app.close();
}
