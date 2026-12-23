import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type Locator, type Page } from "playwright";
import { hashUrl, startApp } from "../node/app-driver.ts";
import type { Box } from "../node/layout-shift.ts";
import {
  overlaps,
  studioFaults,
  studioReport,
  type StudioReport,
  type StudioStep,
} from "../node/studio-shift.ts";

/** Séances du studio mesurées dans un vrai navigateur (lot 22) : démo copiée, jamais `data/`. */
type Combo = {
  name: string;
  width: number;
  height: number;
  scheme: "dark" | "light";
  columns?: Partial<{ left: number; right: number; leftHidden: boolean; rightHidden: boolean }>;
};

const COMBOS: Combo[] = [
  ...[
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ].flatMap(([width, height]) =>
    (["dark", "light"] as const).map((scheme) => ({
      name: `${width}-${scheme === "dark" ? "sombre" : "clair"}`,
      width,
      height,
      scheme,
    })),
  ),
  ...(
    [
      ["colonnes-min", { left: 220, right: 264 }],
      ["colonnes-max", { left: 420, right: 640 }],
      ["masquees", { leftHidden: true, rightHidden: true }],
      ["gauche-masquee", { leftHidden: true }],
    ] as const
  ).flatMap(([name, columns]) =>
    [1280, 1920].map((width) => ({
      name: `${width}-${name}`,
      width,
      height: width === 1280 ? 800 : 1080,
      scheme: "dark" as const,
      columns,
    })),
  ),
];

const LONG = "Exercice inventé au nom assez long pour passer sur deux lignes";

/** Dossier d'essai : la démo, un catalogue plus fourni et deux séances par largeur. */
async function trialRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "sport-studio-essai-"));
  await cp(join(process.cwd(), "app/demo/studio"), root, { recursive: true });
  const bridge = await readFile(join(root, "catalogue/pont-fessier.md"), "utf8");
  await Promise.all(
    Array.from({ length: 24 }, (_, i) =>
      writeFile(
        join(root, `data/catalogue/essai-${i}.md`),
        bridge
          .replace("name: Pont fessier", `name: ${i % 3 ? `Essai ${i}` : `${LONG} ${i}`}`)
          .replace("postures: [{ image: pont-fessier.png, label: Position haute }]\n", "")
          .replace("private: false", "private: true"),
      ),
    ),
  );
  const base = await readFile(join(root, "data/seances/renfo-demo.md"), "utf8");
  await Promise.all(
    COMBOS.flatMap((_, i) => [
      writeFile(join(root, `data/seances/a-${i}.md`), base.replace("Renfo démo", `Essai A ${i}`)),
      writeFile(
        join(root, `data/seances/b-${i}.md`),
        base.replace("Renfo démo", `${LONG} ${i}`).replace("label: Planche", `label: ${LONG}`),
      ),
    ]),
  );
  await mkdir(join(root, "data/profil"), { recursive: true });
  await writeFile(join(root, "data/profil/materiel.md"), "---\ninterieur: [matelas]\n---\n");
  return root;
}

/** Zones suivies ; les rangées portent leur rang, un remplacement change leur identifiant. */
const boxesOf = (page: Page): Promise<Record<string, Box>> =>
  page.evaluate(() => {
    const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
    const put = (name: string, el: Element | null) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      out[name] = { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    for (const side of ["left", "centre", "right"])
      put(`colonne ${side}`, document.querySelector(`[data-column=${side}]`));
    for (const id of ["desk-header", "title", "summary", "desk-line", "save", "seance-menu"])
      put(id, document.querySelector(`[data-testid=${id}]`));
    for (const id of ["shelf-title", "shelf-search", "filter", "nav-search", "new-seance", "send"])
      put(id, document.querySelector(`[data-testid=${id}]`));
    for (const id of ["programme-header", "programme-menu", "duration", "week-calendar"])
      put(id, document.querySelector(`[data-testid=${id}]`));
    for (const id of ["exceptions", "goal-rules", "coverage", "tests", "notes", "ending"])
      put(id, document.querySelector(`[data-testid=${id}]`));
    document.querySelectorAll("[data-testid=week-calendar] [data-day]").forEach((el) => {
      put(`jour ${el.getAttribute("data-day")}`, el);
      put(`jour ${el.getAttribute("data-day")} titre`, el.querySelector("[data-testid=day-main]"));
    });
    document
      .querySelectorAll("[data-programme]")
      .forEach((el) => put(`programme ${el.getAttribute("data-programme")}`, el));
    put("première tuile", document.querySelector("[data-tile]"));
    document
      .querySelectorAll("[data-seance]")
      .forEach((el) => put(`liste ${el.getAttribute("data-seance")}`, el));
    document.querySelectorAll("[data-phase]").forEach((el, i) => {
      put(`phase ${i}`, el.querySelector("[data-testid=phase-title]"));
    });
    document.querySelectorAll("[data-step]").forEach((el, i) => {
      put(`rangée ${i}`, el);
      for (const id of ["handle", "dose", "row-menu"])
        put(`rangée ${i} ${id}`, el.querySelector(`[data-testid=${id}]`));
    });
    return out;
  });

/** Débordements de la page et des colonnes, commandes qui se couvrent ou sortent de leur zone. */
async function faultsOf(page: Page): Promise<string[]> {
  const { wide, controls } = await page.evaluate(() => {
    const wide: string[] = [];
    const label = (el: Element) =>
      (
        el.getAttribute("aria-label") ??
        el.getAttribute("data-testid") ??
        el.textContent ??
        el.tagName
      )
        .trim()
        .slice(0, 50);
    if (document.documentElement.scrollWidth > innerWidth) wide.push("la page déborde en largeur");
    if (document.documentElement.scrollHeight > innerHeight) wide.push("la page défile");
    document.querySelectorAll("[data-column] *").forEach((el) => {
      const s = getComputedStyle(el);
      const scrolls = s.overflowX === "auto" || s.overflowX === "scroll" || s.overflowY === "auto";
      if (scrolls && el.scrollWidth > el.clientWidth + 1)
        wide.push(`colonne qui déborde (${el.scrollWidth} > ${el.clientWidth})`);
    });
    const zones = new Map<string, Record<string, { x: number; y: number; w: number; h: number }>>();
    document
      .querySelectorAll(
        // Un jour désactivé est sous ses cibles de dépôt : voulu.
        "[data-column] button:not([data-help], [data-testid=day-edit]:disabled), [data-column] input, [data-column] select",
      )
      .forEach((el, i) => {
        const column = el.closest("[data-column]")!.getAttribute("data-column")!;
        // Coupé par ce qui défile : seule la partie visible compte.
        let { left, right, top, bottom } = el.getBoundingClientRect();
        const full = right - left;
        for (let p = el.parentElement; p; p = p.parentElement) {
          if (getComputedStyle(p).overflow === "visible") continue;
          const r = p.getBoundingClientRect();
          [left, right] = [Math.max(left, r.left), Math.min(right, r.right)];
          [top, bottom] = [Math.max(top, r.top), Math.min(bottom, r.bottom)];
        }
        if (bottom <= top || full === 0) return;
        if (right - left < full - 1) wide.push(`« ${label(el)} » coupé en largeur`);
        if (right <= left) return;
        const zone = zones.get(column) ?? {};
        zone[`${label(el)} #${i}`] = { x: left, y: top, w: right - left, h: bottom - top };
        zones.set(column, zone);
      });
    return { wide, controls: Object.fromEntries(zones) };
  });
  return [
    ...new Set(wide),
    ...Object.values(controls).flatMap((z) =>
      overlaps(z).map(([a, b]) => `« ${a} » et « ${b} » se couvrent`),
    ),
  ];
}

async function runCombo(
  browser: Browser,
  baseUrl: string,
  combo: Combo,
  index: number,
  outDir: string,
): Promise<StudioReport> {
  const steps: StudioStep[] = [];
  const problems: string[] = [];
  const context = await browser.newContext({
    viewport: { width: combo.width, height: combo.height },
    colorScheme: combo.scheme,
    reducedMotion: "reduce",
    locale: "fr-FR",
  });
  // tsx nomme les fonctions fléchées par `__name`, inconnu dans la page.
  await context.addInitScript("globalThis.__name = (f) => f");
  const page = await context.newPage();
  page.on("pageerror", (e) => problems.push(`${combo.name} · erreur : ${e.message}`));
  if (combo.columns)
    await page.addInitScript(
      (v) => localStorage.setItem("studio-colonnes", v),
      JSON.stringify(combo.columns),
    );
  const settle = () =>
    page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
  const shot = (name: string) =>
    page.screenshot({ path: join(outDir, `${combo.name}-${name}.png`) });
  const check = async (action: string) =>
    problems.push(...(await faultsOf(page)).map((f) => `${combo.name} · ${action} · ${f}`));
  const scrolled = () =>
    page.evaluate(() => document.querySelector("[data-testid=desk-scroll]")?.scrollTop ?? 0);
  const act = async (
    action: string,
    run: () => Promise<unknown>,
    // Amené à l'écran avant la mesure : Playwright défile lui-même avant un clic.
    target?: Locator,
    free?: (before: Record<string, Box>, after: Record<string, Box>) => string[],
  ) => {
    await target?.scrollIntoViewIfNeeded();
    await settle();
    const before = await boxesOf(page);
    const top = await scrolled();
    await run();
    await settle();
    const after = await boxesOf(page);
    // Une rangée ajoutée hors de l'écran est amenée en vue : ce défilement-là ne compte pas.
    const slide = free ? (await scrolled()) - top : 0;
    if (slide)
      for (const [k, b] of Object.entries(before))
        if (/^(rangée|phase) /.test(k)) before[k] = { ...b, y: b.y - slide };
    steps.push({ combo: combo.name, action, before, after, free: free?.(before, after) });
    await check(action);
  };
  const row = (n: number) => page.locator("[data-step]").nth(n);
  const id = (testid: string) => page.locator(`[data-testid=${testid}]`);
  const plus = (n: number, field: string) => row(n).locator(`[data-dose=${field}] [data-bump="1"]`);
  const press = (action: string, target: Locator) => act(action, () => target.click(), target);

  try {
    await page.goto(hashUrl(baseUrl, `/studio/seances/a-${index}`));
    await row(3).waitFor({ timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await settle();
    await check("ouverture");
    await shot("1-ouverture");

    if (!combo.columns?.leftHidden) {
      const go = (slug: string) => async () => {
        // Sans défiler la liste : le changement de séance ne doit rien bouger lui-même.
        await page.locator(`[data-seance="${slug}"]`).evaluate((el) => (el as HTMLElement).click());
        await page.waitForURL(`**/${slug}`);
      };
      await act("changer de séance", go(`b-${index}`));
      await shot("2-nom-long");
      await act("revenir", go(`a-${index}`));
    }
    const dose = (n: number) => row(n).locator("[data-testid=dose-text]");
    await press("choisir une rangée", dose(1));
    await press("changer une dose", plus(1, "hold"));
    await press("choisir une autre rangée", dose(3));
    await press("un repos apparaît", plus(3, "sets"));
    if (!combo.columns?.rightHidden) {
      await press("ouvrir le menu d'une rangée", row(2).locator("[data-testid=row-menu]"));
      await act("ouvrir le remplacement", () => id("replace").click());
      await shot("3-remplacer");
      await press("remplacer", page.locator("[data-tile] [data-add]").nth(1));
    }
    await act("enregistrer", async () => {
      await id("save").click();
      await page.waitForFunction(
        () => document.querySelector("[data-testid=save]")?.textContent?.trim() === "Enregistré",
        null,
        { timeout: 10_000 },
      );
    });
    if (!combo.columns?.rightHidden) {
      const ids = () =>
        page
          .locator("[data-step]")
          .evaluateAll((els) => els.map((e) => e.getAttribute("data-step")));
      const was = await ids();
      let at = -1;
      const click = async () => {
        await page.locator("[data-tile] [data-add]").first().click();
        await settle();
        const now = await ids();
        at = now.findIndex((v) => !was.includes(v));
        if (at < 0) throw new Error("aucun exercice ajouté");
      };
      await act("ajouter", click, undefined, (before, after) => {
        const line = after[`rangée ${at}`].y;
        return Object.keys(before).filter(
          (k) => /^(rangée|phase) /.test(k) && before[k].y >= line - 0.5,
        );
      });
    }
    await shot("4-fin");

    // Le programme : tenir une séance, la poser, voir une autre semaine. Rien n'est enregistré.
    await page.goto(hashUrl(baseUrl, "/studio/programmes/demo"));
    await id("week-calendar").waitFor({ timeout: 20_000 });
    await settle();
    await check("programme");
    await shot("5-programme");
    // Les jours prennent la hauteur du plus chargé : la suite descend, jamais de côté.
    const flow = (before: Record<string, Box>, after: Record<string, Box>) =>
      Object.keys(before).filter(
        (k) =>
          /^(jour .*|week-calendar|exceptions|goal-rules|coverage|tests|notes|ending)$/.test(k) &&
          after[k] &&
          Math.abs(after[k].x - before[k].x) <= 0.5 &&
          Math.abs(after[k].w - before[k].w) <= 0.5,
      );
    if (!combo.columns?.rightHidden) {
      const drop = page.locator('[data-day="mar"] [data-drop=main]');
      const tile = page.locator('[data-row="seance:renfo-demo"] button');
      await press("tenir une séance", tile);
      await shot("6-tenir");
      await act("poser la séance", () => drop.click(), drop, flow);
      await page.locator("[data-testid=pick-week]").click();
      await act(
        "montrer une semaine",
        () => page.locator('[data-week="2"]').click(),
        undefined,
        flow,
      );
      await press("tenir pour une semaine", tile);
      await act("poser pour une semaine", () => drop.click(), drop, flow);
      await shot("7-semaine");
      await act("revenir à la semaine type", () => id("week-done").click(), id("week-done"), flow);
    }
  } catch (e) {
    problems.push(`${combo.name} · parcours arrêté : ${(e as Error).message.split("\n")[0]}`);
    await shot("arret").catch(() => {});
  } finally {
    await context.close();
  }
  return { steps, problems };
}

/** Mesure toutes les largeurs ; rend les défauts, écrit `rapport.md` et les captures. */
export async function runStudioSauts(outDir: string): Promise<string[]> {
  await mkdir(outDir, { recursive: true });
  const root = await trialRoot();
  const previous = process.env.STUDIO_ROOT;
  process.env.STUDIO_ROOT = root;
  try {
    const app = await startApp();
    const browser = await chromium.launch();
    try {
      // Une première page charge les modules : les suivantes ne se gênent plus.
      const parts = [await runCombo(browser, app.baseUrl, COMBOS[0], 0, outDir)];
      for (let i = 1; i < COMBOS.length; i += 4) {
        parts.push(
          ...(await Promise.all(
            COMBOS.slice(i, i + 4).map((c, j) => runCombo(browser, app.baseUrl, c, i + j, outDir)),
          )),
        );
      }
      const report = {
        steps: parts.flatMap((p) => p.steps),
        problems: parts.flatMap((p) => p.problems),
      };
      await writeFile(join(outDir, "rapport.md"), studioReport(report));
      return studioFaults(report);
    } finally {
      await browser.close();
      await app.close();
    }
  } finally {
    if (previous === undefined) delete process.env.STUDIO_ROOT;
    else process.env.STUDIO_ROOT = previous;
    await rm(root, { recursive: true, force: true });
  }
}
