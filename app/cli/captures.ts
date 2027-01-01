/**
 * Captures d'écran de l'appli à 360×640, 412×915 et 1440×900, en sombre, pour la revue à l'œil.
 *
 *   pnpm captures            bundle réel (data/build/bundle.zip), date du jour
 *   pnpm captures --demo     studio fictif (app/demo/studio), lundi 2026-11-30
 *   pnpm captures --clair    le thème clair en plus (les deux thèmes)
 *   pnpm captures --rapide   360×640 sombre seulement, pour itérer sur un écran
 *   pnpm captures --demo --sauts   zones du lecteur et de la saisie mesurées d'un état à l'autre
 *                            (360×640 et 412×915 sombres), rapport.md + sauts.json, pas de PNG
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
import { runStudioSauts } from "./studio-sauts.ts";
import {
  shiftReport,
  shiftViolations,
  stateKey,
  type Box,
  type ShiftSample,
  type StateFlags,
} from "../node/layout-shift.ts";

const DEMO_DATE = "2026-11-30T09:00:00"; // lundi, semaine 1 du programme de démonstration
const MAX_PLAYER_SHOTS = 16;
const MAX_PLAYER_ACTIONS = 60;
/** Séances de la démo parcourues par `--sauts` : séries, tenues, côtés, circuit long. */
const SAUTS_SEANCES = ["renfo-demo", "mobilite-demo", "circuit-demo-long", "tours-demo"];

const { values: args } = parseArgs({
  options: {
    demo: { type: "boolean", default: false },
    clair: { type: "boolean", default: false },
    rapide: { type: "boolean", default: false },
    sauts: { type: "boolean", default: false },
    studio: { type: "boolean", default: false },
    bundle: { type: "string" },
    date: { type: "string" },
    url: { type: "string" },
  },
});

if (args.sauts && !args.demo) {
  console.error("--sauts ne tourne que sur la démo (--demo).");
  process.exit(1);
}

if (args.studio) {
  if (!args.sauts) {
    console.error("--studio va avec --sauts --demo.");
    process.exit(1);
  }
  const at = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const dir = join(process.cwd(), "data/captures", `demo-sauts-studio-${at}`);
  const faults = await runStudioSauts(dir);
  console.log(faults.length ? faults.join("\n") : "Studio : rien ne bouge, rien ne déborde.");
  console.log(`→ ${relative(process.cwd(), dir)}/rapport.md`);
  process.exit(faults.length ? 1 : 0);
}

const allCombos = captureCombos({ light: args.clair });
const combos = args.sauts
  ? allCombos.filter((c) => c.mobile && c.scheme === "dark")
  : args.rapide
    ? allCombos.slice(0, 1)
    : allCombos;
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
const outDir = join(
  root,
  "data/captures",
  `${args.demo ? "demo-" : ""}${args.sauts ? "sauts-" : ""}${stamp}`,
);

const app = await startApp(args.url);
const url = (path: string) => hashUrl(app.baseUrl, path);

type Shot = { combo: string; name: string; file: string };
const shots: Shot[] = [];
const findings: string[] = [];

/** Touche le rond du lecteur ; une série faite reste cochée un instant avant la suite. */
async function tapPrimary(page: Page): Promise<void> {
  const primary = page.getByTestId("primary");
  await primary.click();
  if ((await primary.count()) && (await primary.getAttribute("data-checked"))) {
    await page.clock.runFor(500);
  }
}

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
      // Cible étendue à toute la carte par un `::after` posé en `inset: 0` (lot 15).
      const after = getComputedStyle(el, "::after");
      if (after.position === "absolute" && after.inset === "0px") continue;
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

/**
 * Lecteur (lot 14c) : le minuteur et le bouton principal tiennent à l'écran sans défiler, et le
 * milieu ne déborde pas (la plaque de la posture cède la place).
 */
async function auditPlayer(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    // Pas de fonction nommée ici : le code passé au navigateur n'a pas les aides du compilateur.
    for (const [sel, name] of [
      ["[data-testid=primary]", "bouton principal"],
      ["[data-testid=timer]", "minuteur"],
      ["[data-testid=reps]", "répétitions"],
      ["[data-testid=actions]", "rangée d'actions"],
      ["[data-testid=caution]", "avertissement de prudence"],
    ] as const) {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth + 1) {
        out.push(
          `${name} hors de l'écran (${Math.round(r.top)}–${Math.round(r.bottom)} px sur ${innerHeight})`,
        );
      }
    }
    const stage = document.querySelector<HTMLElement>("[data-testid=stage]");
    if (stage && stage.scrollHeight > stage.clientHeight + 1) {
      out.push(`le milieu du lecteur défile (${stage.scrollHeight} px pour ${stage.clientHeight})`);
    }
    return out;
  });
}

async function runCombo({ scheme, width, height, dir: combo, mobile }: CaptureCombo) {
  const dir = join(outDir, combo);
  await mkdir(dir, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    colorScheme: scheme,
    locale: "fr-FR",
    timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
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
    // Souris posée là où le dernier clic a eu lieu : une rangée resterait teintée au survol.
    if (!mobile) await page.mouse.move(0, 0);
    const file = join(dir, `${String(++n).padStart(2, "0")}-${name}.png`);
    await page.screenshot({ path: file, fullPage, animations: "disabled" });
    shots.push({ combo, name, file });
    for (const f of await audit(page)) note(`${name} : ${f}`);
    if (name.startsWith("lecteur")) for (const f of await auditPlayer(page)) note(`${name} : ${f}`);
  };
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      // La 1re ligne dit l'échec, la suivante utile dit quel élément était attendu.
      const lines = (e as Error).message.split("\n").map((l) => l.trim());
      const waited = lines.find((l) => l.startsWith("- waiting for"));
      note(`étape « ${name} » non faite : ${lines[0]}${waited ? ` (${waited.slice(2)})` : ""}`);
    }
  };
  /** Écran de fin (lot 15) : posé sur l'accueil, capturé si demandé, puis fermé. */
  const closeParty = async (name?: string) => {
    const close = page.getByTestId("celebration-close");
    await close.waitFor({ timeout: 5000 });
    await page.clock.runFor(1_500);
    if (name) await shot(name, false);
    await close.click();
    await close.waitFor({ state: "detached", timeout: 5000 });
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
    await go("/parametres/donnees");
    await shot("parametres-donnees-vide");
    const input = page.getByTestId("file-input");
    await input.setInputFiles({
      name: "faux.zip",
      mimeType: "application/zip",
      buffer: Buffer.from("pas un zip"),
    });
    await shot("parametres-donnees-invalide");
    const cancel = page.getByTestId("cancel-import");
    if (await cancel.isVisible()) await cancel.click();
    await importInPage(page, url, zip, () => shot("parametres-donnees-recu"));
    await shot("parametres-donnees-importe");
  });

  await step("paramètres", async () => {
    await go("/parametres");
    await shot("parametres");
  });

  await step("mes notes, vide", async () => {
    await go("/suivi/notes");
    await shot("notes-vide");
  });

  // Bilan de départ (lot 18) : échelle à six versions, combien, essais, puis la fin. Fait en
  // entier ici : tant qu'il manque, l'accueil et Mes tests ne proposent pas de test de la semaine.
  if (args.demo) {
    await step("bilan de départ", async () => {
      // Lot 20 : tant qu'il manque, sa carte prend la place de la séance du jour.
      await go("/");
      await page.getByTestId("depart-card").waitFor({ timeout: 5000 });
      await shot("accueil-depart", false);
      await go("/suivi/depart");
      await page.getByTestId("ladder").waitFor({ timeout: 5000 });
      await shot("depart-echelle", false);
      await page.getByTestId("ladder-row").first().click();
      await page.getByRole("button", { name: "Augmenter : Combien ?" }).click();
      await shot("depart-combien", false);
      await tapPrimary(page);
      await page.getByTestId("essai").waitFor({ timeout: 5000 });
      await shot("depart-essais", false);
      await tapPrimary(page);
      await page.getByTestId("player").waitFor({ timeout: 5000 });
      await shot("depart-lecteur", false);
      // L'échauffement passé, puis l'essai de souplesse à deux images.
      const pair = page.getByTestId("choices-pair");
      for (let i = 0; i < 10 && !(await pair.isVisible()); i++) {
        await page.getByTestId("action-skip").click();
        await settle();
      }
      await shot("depart-essai-souplesse", false);
      await page.getByTestId("palier-tile").last().click();
      await tapPrimary(page);
      await page.getByTestId("fini").waitFor({ timeout: 5000 });
      await shot("depart-fini", false);
      await go("/");
    });
  }

  await step("accueil, avant", async () => {
    await go("/");
    await shot("accueil-avant");
  });

  await step("accueil, pas aujourd'hui", async () => {
    // Lot 14b : un seul contrôle « Modifier » (⇄), les choix en feuille.
    await page.getByTestId("card-modify").click();
    await page.getByTestId("modify-sheet").waitFor({ timeout: 5000 });
    await shot("accueil-modifier", false);
    await page.getByTestId("modify-drop").click();
    await shot("accueil-pas-aujourdhui");
    // Défait : les passes suivantes repartent d'un jour prévu.
    await page.getByTestId("card-modify").click();
    await page.getByTestId("modify-sheet").waitFor({ timeout: 5000 });
    await shot("accueil-remettre", false);
    await page.getByTestId("modify-restore").click();
    await settle();
  });

  await step("autre chose", async () => {
    await page.getByTestId("card-modify").click();
    await page.getByTestId("modify-change").click();
    await page.getByTestId("choice").first().waitFor({ timeout: 5000 });
    await shot("autre-chose");
  });

  await step("séances", async () => {
    await go("/exercices");
    await shot("exercices");
    await page.getByTestId("order-button").click();
    await page.getByTestId("order-menu").waitFor({ timeout: 5000 });
    await shot("exercices-tri", false);
    await page.keyboard.press("Escape");
    const body = page.getByTestId("body-button");
    if (await body.isVisible()) {
      await body.click();
      await page.getByTestId("body-sheet").waitFor({ timeout: 5000 });
      await shot("exercices-filtre", false);
      await page.getByTestId("sheet-cancel").click();
    }
    // Fiche d'un exercice du catalogue : premier groupe déplié, premier exercice.
    const group = page.getByTestId("exo-group").first();
    if (await group.isVisible()) {
      await group.locator("summary").click();
      await shot("exercices-catalogue");
      await group.getByTestId("exo-link").first().click();
      await page.waitForURL(/exercice\//, { timeout: 5000 });
      await shot("exercice");
    }
  });

  await step("calendrier", async () => {
    await go("/calendrier");
    await shot("calendrier");
    // Feuille d'un jour : un jour de la grille, puis la carte du programme dépliée.
    const day = page.locator("[data-testid^=cal-20]").nth(10);
    if (await day.isVisible()) {
      await day.click();
      await page.getByTestId("day-sheet").waitFor({ timeout: 5000 });
      await shot("calendrier-feuille", false);
      await page.keyboard.press("Escape");
      await page.getByTestId("day-sheet").waitFor({ state: "detached", timeout: 5000 });
    }
    const toggle = page.getByTestId("programme-toggle");
    if (await toggle.isVisible()) {
      await toggle.click();
      await page.getByTestId("programme-body").waitFor({ timeout: 5000 });
      await shot("calendrier-programme");
    }
  });

  for (const slug of seances) {
    await step(`séance ${slug}`, async () => {
      await go(`/seance/${slug}`);
      await shot(`seance-${slug}`);
    });
  }

  // Impression d'une seule séance, atteinte par le contrôle « Imprimer » de sa fiche.
  await step("impression d'une séance", async () => {
    if (!seances[0]) throw new Error("aucune séance dans le bundle");
    await go(`/seance/${seances[0]}`);
    await page.getByTestId("print-seance").click();
    await page.waitForURL(/imprimer\/seances/, { timeout: 5000 });
    await shot("impression-seance");
  });

  await step("lecteur", async () => {
    await go("/");
    // Lot 20 : une flèche ouvre la fiche de la séance, la carte n'écrit plus « Commencer ».
    let start = page.getByTestId("card-open");
    if (!(await start.isVisible())) {
      // Pas de séance ce jour-là : le lecteur est quand même capturé, via la 1re séance du bundle.
      if (!seances[0]) throw new Error("aucune séance dans le bundle");
      await go(`/seance/${seances[0]}`);
      start = page.getByRole("button", { name: "Commencer", exact: true }).first();
      if (!(await start.isVisible())) throw new Error("pas de « Commencer » sur la séance");
    }
    await start.click();
    await settle();
    // Depuis l'accueil, on arrive sur la fiche ; la séance part de la fiche.
    if (!(await page.getByTestId("player").isVisible())) {
      await shot("seance-du-jour");
      await page.getByRole("button", { name: "Commencer", exact: true }).first().click();
    }
    await page.getByTestId("player").waitFor({ timeout: 5000 });
    await shot("lecteur-debut", false);

    const primary = page.getByTestId("primary");
    const player = page.getByTestId("player");
    const card = page.getByTestId("day-card");
    const openMenu = () => page.getByRole("button", { name: "Menu de la séance" }).click();
    const seen = new Set<string>();
    let playerShots = 0;
    let skipShown = false;
    let menuShown = false;
    let stopped = false;

    for (let i = 0; i < MAX_PLAYER_ACTIONS && (await player.isVisible()); i++) {
      const text = (await primary.isVisible()) ? ((await primary.textContent())?.trim() ?? "") : "";
      // État affiché sans les chiffres du minuteur : une capture par état nouveau.
      const key = await player.evaluate((el) => {
        const c = el.cloneNode(true) as HTMLElement;
        c.querySelector("[data-testid=timer]")?.remove();
        return c.innerText;
      });
      if (!seen.has(key) && playerShots < MAX_PLAYER_SHOTS && text !== "Démarrer") {
        seen.add(key);
        playerShots++;
        await shot(`lecteur-${playerShots}`, false);

        if (!skipShown && text === "Pause") {
          skipShown = true;
          await page.getByTestId("action-skip").click();
          await page.getByTestId("skip-banner").waitFor({ timeout: 5000 });
          await shot("lecteur-passe", false);
          // Fiche ⓘ : comment faire le mouvement, puis retour à l'exercice.
          await page.getByTestId("hints-toggle").click();
          await page.getByTestId("hints").waitFor({ timeout: 5000 });
          await shot("lecteur-fiche", false);
          await page.getByTestId("hints-close").click();
          await settle();
        } else if (!menuShown && skipShown) {
          menuShown = true;
          await openMenu();
          await shot("lecteur-menu", false);
          // Note d'un exercice, depuis les notes de la séance.
          const notes = page.getByRole("button", { name: "Toute la séance" });
          if (await notes.isVisible()) {
            await notes.click();
            await page.getByTestId("note-row").last().click();
            await page.getByTestId("player-note").waitFor({ timeout: 5000 });
            await shot("lecteur-note", false);
            await page.keyboard.press("Escape");
            await settle();
            await openMenu();
            await settle(); // Échap, plus bas, n'agit qu'une fois le menu posé.
          }
          // « Ajuster la dose » n'est au menu qu'avec le réglage « Ajuster les doses ».
          const adjust = page.getByRole("button", { name: "Ajuster la dose" });
          if (await adjust.isVisible()) {
            await adjust.click();
            await shot("lecteur-ajuster", false);
          }
          await page.keyboard.press("Escape");
        } else if (menuShown && !stopped) {
          // Arrêter puis reprendre : la carte « Arrêtée » de l'accueil.
          stopped = true;
          await openMenu();
          await page.getByTestId("menu-stop").click();
          await card.waitFor({ timeout: 5000 });
          await settle();
          await shot("accueil-arretee");
          await page.getByRole("button", { name: "Reprendre", exact: true }).click();
          await player.waitFor({ timeout: 5000 });
          continue;
        }
        // Échap rend le focus au bouton : l'anneau de focus clavier n'a rien à faire à l'écran.
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      }
      if (text === "Pause") await page.clock.runFor(65_000);
      else if (text) await tapPrimary(page);
      else await page.clock.runFor(1_000);
      await page.waitForTimeout(50);
    }

    // La séance s'écrit seule ; la fête se pose sur l'accueil, puis la carte faite.
    if (await player.isVisible()) {
      await openMenu();
      await page.getByTestId("menu-stop").click();
    } else await closeParty("fin-de-seance");
    await card.waitFor({ timeout: 5000 });
    await settle();
    await shot("accueil-faite");
  });

  /** Heure simulée d'une autre date, page rechargée : l'accueil suit le jour. */
  const atDay = async (iso: string) => {
    await page.clock.setSystemTime(new Date(iso));
    await page.reload();
    await settle();
  };

  // Dates et programme de démo : sans `--demo`, ces écrans écriraient dans le vrai journal.
  if (args.demo) {
    await step("accueil, activité prévue faite", async () => {
      await atDay("2026-12-02T09:00:00"); // mercredi : marche prévue
      await shot("accueil-activite-prevue");
      await page.getByRole("button", { name: "Fait", exact: true }).first().click();
      await closeParty("fin-activite");
      await shot("accueil-activite-prevue-faite");
    });

    await step("accueil, activité à la place", async () => {
      await atDay("2026-12-03T09:00:00"); // jeudi : renfo prévu
      await page.getByTestId("card-modify").click();
      await page.getByTestId("modify-change").click();
      await page.getByRole("button", { name: "Ajouter une activité" }).click();
      await page.getByLabel("Nom de l'activité").fill("Footing");
      await page.getByRole("button", { name: "Continuer", exact: true }).click();
      await shot("activite-feuille", false);
      await page.getByRole("button", { name: "Fait", exact: true }).last().click();
      await page.getByTestId("day-card").waitFor({ timeout: 5000 });
      await shot("accueil-activite");
    });

    // Jours datés (horloge au jeudi 2026-12-03) : le lundi 30 est passé et tenu, le samedi 5 à venir.
    await step("jour passé", async () => {
      await go("/jour/2026-11-30");
      await shot("jour-passe");
    });

    // Détail d'une entrée : la carte d'un jour passé ouvre la fiche, sa ligne « Faite » mène à l'entrée.
    await step("détail d'une entrée", async () => {
      await go("/jour/2026-11-30");
      // Sur l'image, pas sur le titre : toute la carte ouvre la fiche.
      const image = (await page.getByTestId("card-cover").boundingBox())!;
      await page.mouse.click(image.x + image.width * 0.85, image.y + image.height * 0.35);
      await page.getByTestId("seance-logged").click();
      await page.waitForURL(/\/entree\//, { timeout: 5000 });
      await shot("entree");
    });

    await step("jour à venir", async () => {
      await go("/jour/2026-12-05");
      await shot("jour-futur");
      await page.getByTestId("card-modify").click();
      await page.getByTestId("modify-sheet").waitFor({ timeout: 5000 });
      await shot("jour-futur-modifier", false);
      await page.keyboard.press("Escape");
    });

    // Pause et séance « chaque jour » déclarées depuis leur fiche : rangées faites à l'accueil.
    await step("déjà fait", async () => {
      await go("/seance/pause-bureau");
      await page.getByTestId("already-done").click();
      await page.getByTestId("day-card").waitFor({ timeout: 5000 });
      await shot("accueil-pause-notee");
    });
  }

  await step("suivi", async () => {
    await go("/suivi");
    await shot("suivi");
  });

  if (args.demo) {
    await step("mes tests", async () => {
      // Test à paliers illustrés : fiche, puis saisie à 2 images.
      await go("/suivi/tests/appui-lateral");
      await shot("test-palier");
      await page.getByTestId("test-note").click();
      await page.getByTestId("releve-sheet").waitFor({ timeout: 5000 });
      await shot("test-saisie-2-images", false);
      await page.keyboard.press("Escape");
      // Saisie à 4 images.
      await go("/suivi/tests/orteils");
      await page.getByTestId("test-note").click();
      await page.getByTestId("releve-sheet").waitFor({ timeout: 5000 });
      await shot("test-saisie-4-images", false);
      await page.keyboard.press("Escape");
      // Test noté par côté : saisie, puis la fiche avec G et D dans l'historique.
      await go("/suivi/tests/genou-mur");
      await page.getByTestId("test-note").click();
      await page.getByTestId("releve-sheet").waitFor({ timeout: 5000 });
      await page.getByTestId("side-left").first().click();
      await page.getByTestId("side-right").nth(1).click();
      await shot("test-saisie-cotes", false);
      await page
        .getByTestId("releve-sheet")
        .getByRole("button", { name: "Enregistrer", exact: true })
        .click();
      await page.getByTestId("releve-sheet").waitFor({ state: "detached", timeout: 5000 });
      await page.getByTestId("celebration-close").click({ timeout: 5000 });
      await go("/suivi/tests/genou-mur");
      await shot("test-cotes");
      // Test chiffré : fiche, saisie, enregistrement et fête.
      await go("/suivi/tests/planche");
      await shot("test-chiffre");
      await page.getByTestId("test-note").click();
      await page.getByTestId("releve-value").fill("50");
      await shot("test-noter", false);
      await page
        .getByTestId("releve-sheet")
        .getByRole("button", { name: "Enregistrer", exact: true })
        .click();
      await page.getByTestId("celebration").waitFor({ timeout: 5000 });
      await page.waitForTimeout(1200);
      await shot("test-palier-atteint", false);
      await page.getByTestId("celebration-close").click();
      await shot("tests-apres");
      // Correction : même résultat, date reculée d'un jour.
      await go("/suivi/tests/planche");
      await page.getByTestId("history-row").first().click();
      const date = page.getByTestId("releve-date");
      await date.waitFor({ timeout: 5000 });
      const before = new Date(`${await date.inputValue()}T12:00:00Z`);
      before.setUTCDate(before.getUTCDate() - 1);
      await date.fill(before.toISOString().slice(0, 10));
      await shot("test-corriger", false);
      await page
        .getByTestId("releve-sheet")
        .getByRole("button", { name: "Enregistrer", exact: true })
        .click();
      await page.getByTestId("test-history").waitFor({ timeout: 5000 });
      await shot("test-corrige");
      // Deuxième résultat : la courbe apparaît au-dessus de la liste.
      await page.getByTestId("test-note").click();
      await page.getByTestId("releve-value").fill("40");
      await page
        .getByTestId("releve-sheet")
        .getByRole("button", { name: "Enregistrer", exact: true })
        .click();
      await page.getByTestId("history-curve").waitFor({ timeout: 5000 });
      await page.getByTestId("releve-sheet").waitFor({ state: "detached", timeout: 5000 });
      // Centrée à l'écran : en page entière, « Noter » (collant) la couvrirait.
      await page
        .getByTestId("history-curve")
        .evaluate((el) => el.scrollIntoView({ block: "center" }));
      await shot("test-courbe", false);
      // Tests clés (lot 21) : deux pesées datées, puis Progrès avec ses tuiles et mini-courbes.
      for (const [value, back] of [
        ["61.2", 2],
        ["60.4", 0],
      ] as const) {
        await go("/suivi/tests/poids-demo");
        await page.getByTestId("test-note").click();
        await page.getByTestId("releve-value").fill(value);
        if (back) {
          const day = page.getByTestId("releve-date");
          const d = new Date(`${await day.inputValue()}T12:00:00Z`);
          d.setUTCDate(d.getUTCDate() - back);
          await day.fill(d.toISOString().slice(0, 10));
        }
        await page
          .getByTestId("releve-sheet")
          .getByRole("button", { name: "Enregistrer", exact: true })
          .click();
        await page.getByTestId("releve-sheet").waitFor({ state: "detached", timeout: 5000 });
        const party = page.getByTestId("celebration-close");
        if (await party.isVisible()) await party.click();
      }
      // Repère en centimètres, sans paliers (lot N2) : fiche vide, saisie, puis courbe et sa ligne.
      await go("/suivi/tests/tour-de-taille-demo");
      await shot("test-longueur");
      for (const [value, back] of [
        ["91", 2],
        ["90.5", 0],
      ] as const) {
        await go("/suivi/tests/tour-de-taille-demo");
        await page.getByTestId("test-note").click();
        await page.getByTestId("releve-value").fill(value);
        if (back) {
          const day = page.getByTestId("releve-date");
          const d = new Date(`${await day.inputValue()}T12:00:00Z`);
          d.setUTCDate(d.getUTCDate() - back);
          await day.fill(d.toISOString().slice(0, 10));
        } else {
          await shot("test-longueur-saisie", false);
        }
        await page
          .getByTestId("releve-sheet")
          .getByRole("button", { name: "Enregistrer", exact: true })
          .click();
        await page.getByTestId("releve-sheet").waitFor({ state: "detached", timeout: 5000 });
      }
      await page.getByTestId("history-curve").waitFor({ timeout: 5000 });
      await shot("test-longueur-courbe");
      await go("/suivi");
      await page.getByTestId("key-tests").waitFor({ timeout: 5000 });
      await shot("suivi-tests-cles");
    });

    await step("mes notes", async () => {
      // La note du jour s'écrit depuis la page Notes, sans créer d'imprévu.
      await go("/suivi/notes");
      await page.getByTestId("note-today").click();
      await page.getByTestId("note-sheet").waitFor({ timeout: 5000 });
      await page.getByTestId("note-sheet").locator("textarea").fill("Jambes lourdes ce matin.");
      await page.getByTestId("note-sheet").getByRole("button", { name: "Enregistrer" }).click();
      await settle();
      // Réponse du coach (démo) : non lue à Suivi, puis lue en ouvrant Notes.
      await go("/suivi");
      await shot("suivi-reponse");
      await go("/suivi/notes");
      await shot("notes-reponse");
      await go("/suivi");
      await shot("suivi-reponse-lue");
      await go("/suivi/notes");
      await shot("notes");
      await page.getByTestId("note-today").click();
      await page.getByTestId("note-sheet").waitFor({ timeout: 5000 });
      await shot("notes-noter", false);
      // Note du jour modifiée après la réponse : « Avant ta modification ».
      await page.getByTestId("note-sheet").locator("textarea").fill("Jambes lourdes, ça va mieux.");
      await page.getByTestId("note-sheet").getByRole("button", { name: "Enregistrer" }).click();
      await settle();
      await shot("notes-reponse-ancienne");
    });

    // Bilan (lot 17b) : le dernier samedi du programme de démo, tests à 2 et 4 images, chrono, mesure.
    await step("bilan", async () => {
      await atDay("2026-12-26T09:00:00");
      await go("/");
      await shot("accueil-jour-de-bilan");
      await go("/seance/bilan-demo");
      await page.getByRole("button", { name: "Commencer", exact: true }).first().click();
      const player = page.getByTestId("player");
      await player.waitFor({ timeout: 5000 });
      await page.getByTestId("action-skip").click();
      await page.getByTestId("choices-pair").waitFor({ timeout: 5000 });
      await shot("lecteur-test-2-images", false);
      await page.getByTestId("palier-tile").last().click();
      await shot("lecteur-test-choisi", false);
      await tapPrimary(page);
      // Test chiffré avec prudence : chrono, puis la valeur à la main.
      await page.getByTestId("chrono-start").waitFor({ timeout: 5000 });
      await shot("lecteur-test-chiffre-caution", false);
      await page.getByTestId("chrono-start").click();
      await shot("lecteur-test-chrono-avant", false);
      await tapPrimary(page);
      await page.clock.runFor(1_000);
      await shot("lecteur-test-chrono-place", false);
      await page.clock.runFor(41_000);
      await shot("lecteur-test-chrono", false);
      await page.getByTestId("chrono-stop").click();
      await shot("lecteur-test-mesure", false);
      await tapPrimary(page);
      // Quatre images, « Pas encore », puis une mesure sans chrono.
      await page.getByTestId("none").waitFor({ timeout: 5000 });
      await shot("lecteur-test-4-images", false);
      await page.getByTestId("none").click();
      await tapPrimary(page);
      await page.getByTestId("releve-value").waitFor({ timeout: 5000 });
      await page.getByTestId("releve-value").fill("2");
      await tapPrimary(page);
      // Retour au calme, puis l'écran de fin, puis « Terminer » (sans fête).
      await tapPrimary(page);
      await page.getByTestId("bilan-end").waitFor({ timeout: 5000 });
      await shot("lecteur-test-fin", false);
      await page.getByTestId("bilan-done").click();
      await player.waitFor({ state: "detached", timeout: 5000 });
      // Une note passée avec la réponse du coach, sur sa page d'un jour.
      await go("/jour/2026-12-03");
      await shot("jour-reponse");
      if (await page.getByTestId("day-reponse").isVisible()) {
        await page.getByTestId("day-reponse").click();
        await page.getByTestId("note-day").first().waitFor({ timeout: 5000 });
        await shot("notes-jour");
      }
    });
  }

  await step("données après séance", async () => {
    await go("/parametres/donnees");
    await shot("parametres-donnees-apres");
  });

  if (args.demo) {
    // Séance en tours, dans ses deux affichages (réglage « Séance en tours »).
    // Un jour par affichage : une séance arrêtée le jour même se reprendrait au milieu.
    for (const [view, day] of [
      ["liste", "2026-12-27"],
      ["image", "2026-12-28"],
    ] as const) {
      await step(`tours, ${view}`, async () => {
        await atDay(`${day}T09:00:00`);
        await go("/parametres");
        await page
          .getByTestId("rounds-view")
          .getByText(view === "liste" ? "Liste" : "Grande image", { exact: true })
          .click();
        await go("/seance/tours-demo");
        if (view === "liste") await shot("tours-fiche");
        await page.getByRole("button", { name: "Commencer", exact: true }).first().click();
        const player = page.getByTestId("player");
        await player.waitFor({ timeout: 5000 });
        await shot(`tours-${view}-debut`, false);
        const primary = page.getByTestId("primary");
        if ((await primary.textContent())?.trim() === "Démarrer") await tapPrimary(page);
        await page.clock.runFor(12_000);
        await shot(`tours-${view}-travail`, false);
        await page.clock.runFor(22_000);
        await shot(`tours-${view}-entre-deux`, false);
        await page.clock.runFor(45_000);
        await shot(`tours-${view}-suite`, false);
        await page.clock.runFor(45_000);
        await shot(`tours-${view}-entre-tours`, false);
        await page.getByRole("button", { name: "Menu de la séance" }).click();
        await page.getByTestId("menu-stop").click();
        await player.waitFor({ state: "detached", timeout: 5000 });
      });
    }
  }

  // En dernier (l'horloge recule) : la date la plus longue de l'année, en-tête de l'accueil à 360 px.
  if (args.demo) {
    await step("accueil, date longue", async () => {
      await go("/");
      await atDay("2026-09-30T09:00:00"); // « Mercredi 30 septembre »
      await shot("accueil-date-longue");
    });
  }

  await browser.close();
  console.log(`${combo} : ${n} captures`);
}

const samples: ShiftSample[] = [];
const notMeasured: string[] = [];

/**
 * Parcours du mode `--sauts` : pas de capture, une mesure des zones `data-stable` à chaque état
 * du lecteur, du bilan de départ, de la saisie d'un test et d'un bilan (lot 19a).
 */
async function runSauts({ scheme, width, height, dir: combo, mobile }: CaptureCombo) {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: mobile,
    hasTouch: mobile,
    colorScheme: scheme,
    locale: "fr-FR",
    timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const page = await context.newPage();
  await page.clock.install({ time: clockTime });
  page.on("pageerror", (e) => findings.push(`- **${combo}** — erreur JS : ${e.message}`));

  const settle = async () => {
    await page.waitForLoadState("networkidle").catch(() => {});
    await page.waitForTimeout(250);
  };
  const go = async (path: string) => {
    await page.goto(url(path));
    await settle();
  };
  const atDay = async (iso: string) => {
    await page.clock.setSystemTime(new Date(iso));
    await page.reload();
    await settle();
  };
  const closeParty = async () => {
    const close = page.getByTestId("celebration-close");
    if (!(await close.isVisible())) return;
    await page.clock.runFor(1_500);
    await close.click();
    await close.waitFor({ state: "detached", timeout: 5000 });
  };

  /** Relève les zones visibles de l'écran et en pousse un échantillon. */
  const measure = async (parcours: string) => {
    await settle();
    // Pas de fonction nommée ici : le code passé au navigateur n'a pas les aides du compilateur.
    const read = await page.evaluate(() => {
      const boxes: Record<string, { x: number; y: number; w: number; h: number; font?: number }> =
        {};
      for (const el of document.querySelectorAll<HTMLElement>("[data-stable]")) {
        const name = el.dataset.stable ?? "";
        const r = el.getBoundingClientRect();
        if (name in boxes) continue;
        if (getComputedStyle(el).display === "none" || r.width <= 0 || r.height <= 0) continue;
        boxes[name] = { x: r.x, y: r.y, w: r.width, h: r.height };
        if (name === "chiffre") boxes[name].font = parseFloat(getComputedStyle(el).fontSize);
      }
      let vignettes = 0;
      for (const el of document.querySelectorAll<HTMLElement>(
        "[data-testid=palier-tile], [data-testid=ladder-row]",
      )) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none") vignettes++;
      }
      const chiffre = document.querySelector<HTMLElement>("[data-stable=chiffre]");
      const side = document.querySelector<HTMLElement>("[data-testid=passage]");
      const sideText = side?.textContent ?? "";
      return {
        boxes,
        posture:
          "image" in boxes &&
          !!document.querySelector(
            "[data-testid=posture][data-stable=image], [data-testid=posture] [data-stable=image]",
          ),
        vignettes,
        chiffre: "chiffre" in boxes ? (chiffre?.dataset.chiffre ?? null) : null,
        repos: !!document.querySelector("[data-stable=info][data-testid=upcoming]"),
        cote: /gauche/i.test(sideText) ? "G" : /droit/i.test(sideText) ? "D" : null,
      };
    });
    if (Object.keys(read.boxes).length === 0) return;
    const flags: StateFlags = {
      posture: read.posture,
      vignettes: read.vignettes,
      chiffre: read.chiffre,
      repos: read.repos,
      cote: read.cote as StateFlags["cote"],
    };
    const boxes: Record<string, Box> = read.boxes;
    const sample: ShiftSample = { combo, parcours, state: stateKey(flags), boxes };
    const twin = samples.some(
      (o) =>
        o.combo === combo &&
        o.parcours === parcours &&
        o.state === sample.state &&
        JSON.stringify(o.boxes) === JSON.stringify(boxes),
    );
    if (!twin) samples.push(sample);
  };

  /** Un parcours qui casse est noté « non mesuré » ; le suivant continue. */
  const step = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
    } catch (e) {
      notMeasured.push(`${name} (${combo}) : ${(e as Error).message.split("\n")[0].trim()}`);
    }
  };

  await step("import du bundle", async () => {
    await importInPage(page, url, zip);
  });

  // La tête d'un jour est la même à l'accueil et sur un autre jour (lot 21b).
  await step("tete", async () => {
    await go("/");
    await measure("tete");
    await go("/jour/2026-12-01");
    await measure("tete");
  });

  await step("depart", async () => {
    const p = "depart";
    await go("/suivi/depart");
    await page.getByTestId("ladder").waitFor({ timeout: 5000 });
    await measure(p);
    await page.getByTestId("ladder-row").first().click();
    await page.getByRole("button", { name: "Augmenter : Combien ?" }).click();
    await measure(p);
    await tapPrimary(page);
    await page.getByTestId("essai").waitFor({ timeout: 5000 });
    await measure(p);
    await tapPrimary(page);
    await page.getByTestId("player").waitFor({ timeout: 5000 });
    await measure(p);
    const pair = page.getByTestId("choices-pair");
    for (let i = 0; i < 10 && !(await pair.isVisible()); i++) {
      await page.getByTestId("action-skip").click();
      await settle();
    }
    await measure(p);
    await page.getByTestId("palier-tile").last().click();
    await tapPrimary(page);
    await page.getByTestId("fini").waitFor({ timeout: 5000 });
    await measure(p);
    await go("/");
  });

  {
    for (const slug of SAUTS_SEANCES) {
      await step(`lecteur ${slug}`, async () => {
        // La liste des tours a son propre gabarit : comparée à elle-même, pas au lecteur.
        const p = slug === "tours-demo" ? "tours" : "lecteur";
        await go("/");
        await go(`/seance/${slug}`);
        await page.getByRole("button", { name: "Commencer", exact: true }).first().click();
        const player = page.getByTestId("player");
        await player.waitFor({ timeout: 5000 });
        const primary = page.getByTestId("primary");
        for (let i = 0; i < MAX_PLAYER_ACTIONS && (await player.isVisible()); i++) {
          const text = (await primary.isVisible())
            ? ((await primary.textContent())?.trim() ?? "")
            : "";
          await measure(p);
          if (text === "Démarrer") {
            await tapPrimary(page);
            await page.clock.runFor(3_000);
            await measure(p);
            continue;
          }
          // Un tenu par côté : 65 s sauteraient le côté droit, on avance côté par côté.
          const sideNow =
            text === "Pause"
              ? ((await page
                  .getByTestId("side")
                  .first()
                  .textContent({ timeout: 500 })
                  .catch(() => "")) ?? "")
              : "";
          if (/gauche/i.test(sideNow)) await page.clock.runFor(11_000);
          else if (text === "Pause") await page.clock.runFor(65_000);
          else if (text) await tapPrimary(page);
          else await page.clock.runFor(1_000);
          await page.waitForTimeout(50);
        }
        await closeParty();
      });
    }
  }

  await step("saisie", async () => {
    for (const slug of ["appui-lateral", "orteils", "planche"]) {
      await go(`/suivi/tests/${slug}`);
      await page.getByTestId("test-note").click();
      await page.getByTestId("releve-sheet").waitFor({ timeout: 5000 });
      await measure("saisie");
      await page.keyboard.press("Escape");
      await settle();
    }
  });

  await step("test", async () => {
    const p = "test";
    await atDay("2026-12-26T09:00:00");
    await go("/seance/bilan-demo");
    await page.getByRole("button", { name: "Commencer", exact: true }).first().click();
    const player = page.getByTestId("player");
    await player.waitFor({ timeout: 5000 });
    await page.getByTestId("action-skip").click();
    await page.getByTestId("choices-pair").waitFor({ timeout: 5000 });
    await measure(p);
    await page.getByTestId("palier-tile").last().click();
    await measure(p);
    await tapPrimary(page);
    await page.getByTestId("chrono-start").waitFor({ timeout: 5000 });
    await measure(p);
    // La mesure a son propre gabarit (celui du lecteur), comparé entre ses quatre états.
    await page.getByTestId("chrono-start").click();
    await measure("chrono");
    await tapPrimary(page);
    await page.clock.runFor(1_000);
    await measure("chrono");
    await page.clock.runFor(6_000);
    await measure("chrono");
    await page.getByTestId("chrono-stop").click();
    await measure("chrono");
    await tapPrimary(page);
    await page.getByTestId("none").waitFor({ timeout: 5000 });
    await measure(p);
    await page.getByTestId("none").click();
    await tapPrimary(page);
    await page.getByTestId("releve-value").waitFor({ timeout: 5000 });
    await page.getByTestId("releve-value").fill("2");
    await measure(p);
    await tapPrimary(page);
    await tapPrimary(page);
    await page.getByTestId("bilan-end").waitFor({ timeout: 5000 });
    await measure(p);
  });

  await browser.close();
  console.log(`${combo} : ${samples.filter((x) => x.combo === combo).length} états relevés`);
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
  if (args.sauts) {
    for (const combo of combos) await runSauts(combo);
    await mkdir(outDir, { recursive: true });
    await writeFile(join(outDir, "sauts.json"), JSON.stringify(samples, null, 2));
    await writeFile(
      join(outDir, "rapport.md"),
      `${shiftReport(samples, notMeasured)}\n## À vérifier\n\n${findings.length ? findings.join("\n") : "Rien de détecté automatiquement."}\n`,
    );
    console.log(`\n${relative(root, outDir)}/rapport.md : ${samples.length} échantillon(s)`);
    const violations = shiftViolations(samples);
    if (violations.length > 0) {
      console.error(`${violations.length} zone(s) qui bougent :`);
      for (const r of violations) {
        console.error(`  ${r.combo} ${r.parcours} ${r.element} (pire : ${r.worst ?? "police"})`);
      }
      process.exitCode = 1;
    }
  } else {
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
  }
} finally {
  await app.close();
}
