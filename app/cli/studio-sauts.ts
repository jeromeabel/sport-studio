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

/** La page Plan prend toute la largeur : les colonnes réglables ne la changent pas. */
const PLANS = COMBOS.filter((c) => !c.columns);

const LONG = "Exercice inventé au nom assez long pour passer sur deux lignes";

/** Objectifs inventés, écrits en phrases : ils ne doivent pas pousser la grille. */
const GOALS = [
  "tenir la planche plus longtemps (une minute, sans trembler ni creuser le dos) ; d'abord bouger",
  "marcher plus loin",
  "tenir debout sur une jambe",
  "vingt ponts",
  "toucher le mur du bout des doigts, assis puis debout, les deux jambes tendues, sans forcer",
];
const goalRow = (texte: string, i: number) =>
  `  - { id: but-${i}, texte: "${texte}", rang: general }\n`;
const goalTarget = (_: string, i: number) => `  - { id: but-${i}, cibles: [renfo-demo] }\n`;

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
  // Un plan par passage : chacun enregistre le sien.
  const plan = await readFile(join(root, "data/programmes/demo.md"), "utf8");
  await Promise.all(
    PLANS.map((c) =>
      writeFile(
        join(root, `data/programmes/plan-${c.name}.md`),
        plan
          .replace("name: Démo", `name: Plan ${c.name}`)
          .replace("blocks:", "objectifs:\n" + GOALS.map(goalTarget).join("") + "blocks:"),
      ),
    ),
  );
  // Les objectifs de la démo (fiche complète), puis des phrases longues sans rien d'autre.
  const goals = join(root, "data/profil/objectifs.md");
  const demoGoals = await readFile(goals, "utf8");
  await writeFile(goals, demoGoals.replace(/\n---\n/, `\n${GOALS.map(goalRow).join("")}---\n`));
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
    await page.goto(hashUrl(baseUrl, `/studio/seances/a-${index}/reglages`));
    await row(3).waitFor({ timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await settle();
    await check("ouverture");
    await shot("1-ouverture");

    if (!combo.columns?.leftHidden) {
      const go = (slug: string) => async () => {
        // Sans défiler la liste : le changement de séance ne doit rien bouger lui-même.
        await page.locator(`[data-seance="${slug}"]`).evaluate((el) => (el as HTMLElement).click());
        await page.waitForURL(`**/${slug}/reglages`);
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

/** Zones de la page Plan. `flat` : seules la place en hauteur et la hauteur comptent. */
const planBoxesOf = async (page: Page, flat: boolean): Promise<Record<string, Box>> => {
  const boxes = await page.evaluate(() => {
    const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
    const top = window.scrollY;
    const put = (name: string, el: Element | null) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      out[name] = { x: r.x, y: r.y + top, w: r.width, h: r.height };
    };
    for (const id of ["plan-status", "plan-goals", "plan-grid", "plan-pane", "pane-close"])
      put(id, document.querySelector(`[data-testid=${id}]`));
    put("titre", document.querySelector("h1"));
    for (const attr of ["data-week", "data-cell", "data-test-week"])
      document
        .querySelectorAll(`[data-testid=plan-grid] [${attr}]`)
        .forEach((el) => put(`${attr} ${el.getAttribute(attr)}`, el));
    document
      .querySelectorAll("[data-row]")
      .forEach((el) => put(`jour ${el.getAttribute("data-row")}`, el.querySelector(".day")));
    return out;
  });
  if (!flat) return boxes;
  return Object.fromEntries(
    Object.entries(boxes)
      .filter(([k]) => !/^(plan-pane|pane-close)$/.test(k))
      .map(([k, b]) => [k, { ...b, x: 0, w: 1 }]),
  );
};

/** Une posture debout (image haute) se voit en entier : elle ne sort pas de son cadre. */
const tallImageFaults = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const frames = [...document.querySelectorAll("[data-testid=plan-pane] .image")];
    if (!frames.length) return ["aucune image d'exercice à mesurer"];
    const tall = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="900"/>')}`;
    const faults: string[] = [];
    for (const frame of frames) {
      const old = [...frame.childNodes];
      // Copie de l'image d'origine : elle porte l'attribut de style du composant.
      const model = frame.querySelector("img");
      if (!model) continue;
      const probe = model.cloneNode() as HTMLImageElement;
      probe.src = tall;
      await probe.decode();
      frame.replaceChildren(probe);
      if (probe.getBoundingClientRect().height > frame.getBoundingClientRect().height + 0.5)
        faults.push("image haute coupée dans son cadre");
      frame.replaceChildren(...old);
    }
    return faults;
  });

/** Débordements et cases qui se couvrent sur la page Plan ; elle a le droit de défiler. */
const planFaultsOf = async (page: Page): Promise<string[]> => {
  const { wide, cells } = await page.evaluate(() => {
    const wide: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) wide.push("la page déborde en largeur");
    const pane = document.querySelector("[data-testid=plan-pane]");
    if (pane && pane.scrollWidth > pane.clientWidth + 1) wide.push("le volet déborde en largeur");
    // Un objectif court se lit en entier : ce sont les longs qui cèdent la place.
    for (const el of document.querySelectorAll("[data-goal] .truncate"))
      if ((el.textContent ?? "").length < 20 && el.scrollWidth > el.clientWidth + 1)
        wide.push(`objectif court coupé : ${el.textContent}`);
    const heads = [...document.querySelectorAll("[data-testid=plan-grid] [data-week]")].map(
      (el) => el.getBoundingClientRect().x,
    );
    for (const el of document.querySelectorAll("[data-cell]"))
      if (!heads.some((x) => Math.abs(x - el.getBoundingClientRect().x) < 1.5))
        wide.push(`case ${el.getAttribute("data-cell")} pas sous sa semaine`);
    const cells: Record<string, { x: number; y: number; w: number; h: number }> = {};
    const add = (name: string, el: Element) => {
      const r = el.getBoundingClientRect();
      cells[name] = { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    document
      .querySelectorAll("[data-cell]")
      .forEach((el) => add(`case ${el.getAttribute("data-cell")}`, el));
    if (pane) add("volet", pane);
    return { wide, cells };
  });
  return [...wide, ...overlaps(cells).map(([a, b]) => `« ${a} » et « ${b} » se couvrent`)];
};

/** Page Plan (lot 25) : volet fermé, ouvert, dose changée, message. */
async function runPlan(
  browser: Browser,
  baseUrl: string,
  combo: Combo,
  outDir: string,
): Promise<StudioReport> {
  const steps: StudioStep[] = [];
  const problems: string[] = [];
  const name = `${combo.name} · plan`;
  const context = await browser.newContext({
    viewport: { width: combo.width, height: combo.height },
    colorScheme: combo.scheme,
    reducedMotion: "reduce",
    locale: "fr-FR",
  });
  await context.addInitScript("globalThis.__name = (f) => f");
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => problems.push(`${name} · erreur : ${e.message}`));
  const status = page.locator("[data-testid=plan-status]");
  const settle = () =>
    page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
  const shot = (id: string) => page.screenshot({ path: join(outDir, `${combo.name}-${id}.png`) });
  // Une dose changée une seule semaine coupe sa bande en deux : la hauteur, elle, ne change pas.
  const split = (before: Record<string, Box>, after: Record<string, Box>) =>
    Object.keys(before).filter(
      (k) =>
        k.startsWith("data-cell ") &&
        after[k] &&
        Math.abs(after[k].y - before[k].y) <= 0.5 &&
        Math.abs(after[k].h - before[k].h) <= 0.5,
    );
  const act = async (
    action: string,
    run: () => Promise<unknown>,
    {
      flat = false,
      target,
      dose = false,
    }: { flat?: boolean; target?: Locator; dose?: boolean } = {},
  ) => {
    // Amené à l'écran avant la mesure : Playwright défile lui-même avant un clic.
    await target?.scrollIntoViewIfNeeded();
    await settle();
    const before = await planBoxesOf(page, flat);
    await run();
    await settle();
    const after = await planBoxesOf(page, flat);
    steps.push({ combo: name, action, before, after, free: dose ? split(before, after) : [] });
    problems.push(...(await planFaultsOf(page)).map((f) => `${name} · ${action} · ${f}`));
  };
  const saved = () => status.getByText("Enregistré", { exact: true }).waitFor({ timeout: 10_000 });
  try {
    await page.goto(hashUrl(baseUrl, `/studio/plan/plan-${combo.name}`));
    await page.locator("[data-cell]").first().waitFor({ timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await act("ouverture", async () => {});
    await shot("8-plan");
    await act("ouvrir un jour", () => page.locator("[data-cell^=lun-]").first().click(), {
      flat: true,
    });
    // La planche, exercice principal, s'ouvre avec le jour.
    const line = page.locator("[data-step=planche]");
    const plus = line.locator('button[aria-label^="Plus, "]').first();
    await act(
      "changer une dose",
      async () => {
        await plus.click();
        await status.getByText("Enregistrement…").waitFor({ timeout: 5_000 });
      },
      { target: plus, dose: true },
    );
    await shot("9-plan-dose");
    await act("dose enregistrée", saved);
    await page.route("**/api/studio/**", (r) =>
      r.request().method() === "GET" ? r.continue() : r.abort(),
    );
    await act(
      "message : pas enregistré",
      async () => {
        await plus.click();
        await status.getByText("Pas enregistré").waitFor({ timeout: 10_000 });
      },
      { target: plus, dose: true },
    );
    await shot("10-plan-message");
    await page.unroute("**/api/studio/**");
    await act("réessayer", async () => {
      await status.getByRole("button", { name: "Réessayer" }).click();
      await saved();
    });
    problems.push(...(await tallImageFaults(page)).map((f) => `${name} · ${f}`));
    const other = page.locator("[data-step=pont] button").first();
    await act("ouvrir un autre exercice", () => other.click(), { target: other });
    await act(
      "fermer le volet",
      () => page.locator("[data-testid=pane-close]").dispatchEvent("click"),
      {
        flat: true,
      },
    );
  } catch (e) {
    problems.push(`${name} · parcours arrêté : ${(e as Error).message.split("\n")[0]}`);
    await shot("plan-arret").catch(() => {});
  } finally {
    await context.close();
  }
  return { steps, problems };
}

/** Page Séance (lot 25b) : aucun volet ni message ne déplace la séance derrière lui. */
async function runSeancePage(
  browser: Browser,
  baseUrl: string,
  combo: Combo,
  outDir: string,
): Promise<StudioReport> {
  const steps: StudioStep[] = [];
  const problems: string[] = [];
  const name = `${combo.name} · séance`;
  const context = await browser.newContext({
    viewport: { width: combo.width, height: combo.height },
    colorScheme: combo.scheme,
    reducedMotion: "reduce",
    locale: "fr-FR",
  });
  await context.addInitScript("globalThis.__name = (f) => f");
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => problems.push(`${name} · erreur : ${e.message}`));
  const boxes = (): Promise<Record<string, Box>> =>
    page.evaluate(() => {
      const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
      const put = (key: string, el: Element) => {
        const r = el.getBoundingClientRect();
        out[key] = { x: r.x, y: r.y, w: r.width, h: r.height };
      };
      for (const q of ["h1", "[data-testid=add-exercise]", "[data-testid=seance-status]"])
        document.querySelectorAll(q).forEach((el) => put(q, el));
      document.querySelectorAll("[data-testid=step-row]").forEach((el, i) => {
        put(`rangée ${i}`, el);
        el.querySelectorAll("[data-testid]").forEach((x) =>
          put(`rangée ${i} ${x.getAttribute("data-testid")}`, x),
        );
      });
      return out;
    });
  const act = async (action: string, run: () => Promise<unknown>) => {
    const before = await boxes();
    await run();
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
    steps.push({ combo: name, action, before, after: await boxes(), free: [] });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      problems.push(`${name} · ${action} · la page déborde`);
  };
  const row = (n: number) => page.locator("[data-testid=step-row]").nth(n);
  const pane = page.locator("[data-testid=seance-pane]");
  try {
    await page.goto(hashUrl(baseUrl, `/studio/seances/b-${PLANS.indexOf(combo)}`));
    await row(1).waitFor({ timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await act("ouvrir une étape", async () => {
      await row(0).click();
      await pane.waitFor();
    });
    await page.screenshot({ path: join(outDir, `${combo.name}-11-seance-etape.png`) });
    await act("fermer le volet", () =>
      page.locator("[data-testid=pane-close]").dispatchEvent("click"),
    );
    await act("ouvrir l'ajout", async () => {
      await page.locator("[data-testid=add-exercise]").click();
      await pane.waitFor();
    });
    await page.screenshot({ path: join(outDir, `${combo.name}-12-seance-ajout.png`) });
    await act("fermer l'ajout", () =>
      page.locator("[data-testid=pane-close]").dispatchEvent("click"),
    );
  } catch (e) {
    problems.push(`${name} · parcours arrêté : ${(e as Error).message.split("\n")[0]}`);
  } finally {
    await context.close();
  }
  return { steps, problems };
}

/** Page Calendrier (lot 25b) : ni un geste ni un changement de mois ne déplacent la semaine ;
 * un mot cherché, un muscle ou « Tous » ne déplacent pas la colonne de gauche des Exercices. */
async function runDaysAndExercises(
  browser: Browser,
  baseUrl: string,
  combo: Combo,
  outDir: string,
): Promise<StudioReport> {
  const steps: StudioStep[] = [];
  const problems: string[] = [];
  const name = `${combo.name} · calendrier`;
  const context = await browser.newContext({
    viewport: { width: combo.width, height: combo.height },
    colorScheme: combo.scheme,
    reducedMotion: "reduce",
    locale: "fr-FR",
  });
  await context.addInitScript("globalThis.__name = (f) => f");
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => problems.push(`${name} · erreur : ${e.message}`));
  const boxes = (): Promise<Record<string, Box>> =>
    page.evaluate(() => {
      const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
      const put = (key: string, el: Element) => {
        const r = el.getBoundingClientRect();
        out[key] = { x: r.x, y: r.y, w: r.width, h: r.height };
      };
      const all = (q: string) => document.querySelectorAll(q);
      // D'un objectif à l'autre, le titre peut passer à la ligne : on suit son icône.
      const title = document.querySelector("[data-testid=goal]") ? "h1 svg" : "h1";
      for (const q of [title, "#calendar-week", '[aria-label="Mois d\'après"]'])
        all(q).forEach((el) => put(q, el));
      const left =
        "[aria-label='Chercher un exercice'], [data-testid^=scope-], [data-testid=muscle-line], svg[role=group]";
      all(left).forEach((el, i) => put(`exercices ${i}`, el));
      // Le premier de chaque ligne : le mois montré change, pas la grille.
      all("[data-testid=month-cell]").forEach((el, i) => i < 28 && put(`case ${i}`, el));
      all("[data-testid=week-day]").forEach((el, i) => put(`jour ${i}`, el));
      all("[data-line]").forEach((el, i) => put(`ligne ${i}`, el));
      all("[data-testid=goal-row]").forEach((el, i) => put(`objectif ${i}`, el));
      const profil =
        "[data-testid=facts], [data-testid=weights], [data-testid=spot-row], [data-testid=copy]";
      all(profil).forEach((el, i) => put(`profil ${i}`, el));
      return out;
    });
  const act = async (action: string, run: () => Promise<unknown>) => {
    const before = await boxes();
    await run();
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
    steps.push({ combo: name, action, before, after: await boxes(), free: [] });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      problems.push(`${name} · ${action} · la page déborde`);
  };
  // Le journal reste en mémoire : les trois largeurs partagent la même racine d'essai.
  let entries: { id: string; removed?: boolean }[] = [];
  await page.route("**/api/studio/journal", async (route) => {
    const request = route.request();
    if (request.method() === "POST") {
      const { entry } = request.postDataJSON() as { entry: (typeof entries)[number] };
      entries = [...entries.filter((x) => x.id !== entry.id), ...(entry.removed ? [] : [entry])];
    }
    await route.fulfill({ json: { entries } });
  });
  const chosen = page.locator("[data-testid=week-day][data-chosen=true]");
  try {
    // Le dimanche, la démo ne prévoit rien : on mesure la veille.
    const now = new Date();
    if (now.getDay() === 0) await page.clock.install({ time: now.getTime() - 86_400_000 });
    await page.goto(hashUrl(baseUrl, "/studio/calendrier"));
    await chosen.waitFor({ timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(outDir, `${combo.name}-13-calendrier.png`) });
    const gesture = chosen.locator("[data-line] button").first();
    if (await gesture.count()) {
      await act("noter fait", async () => {
        await gesture.click();
        await chosen.getByText("Pas fait").first().waitFor();
      });
      await act("défaire", async () => {
        await gesture.click();
        await chosen.getByText("Je l'ai fait").first().waitFor();
      });
    } else problems.push(`${name} · aucun geste à mesurer aujourd'hui`);
    const next = page.locator('[aria-label="Mois d\'après"]');
    if (await next.isEnabled()) await act("mois d'après", () => next.click());
    const other = page.locator("[data-testid=week-day][data-chosen=false]").last();
    const date = await other.getAttribute("data-date");
    const touched = page.locator(`[data-testid=week-day][data-date="${date}"]`);
    await touched.scrollIntoViewIfNeeded();
    const from = (await touched.boundingBox())!.y;
    await touched.locator("[data-testid=choose-day]").click();
    await page.waitForTimeout(200);
    const gap = Math.round((await touched.boundingBox())!.y - from);
    if (gap) problems.push(`${name} · choisir un autre jour · sa rangée bouge de ${gap} px`);

    await page.goto(hashUrl(baseUrl, "/studio/exercices"));
    await page.locator("[data-testid=exercise-card]").first().waitFor();
    await act("exercices : tous", () => page.locator("[data-testid=scope-all]").click());
    await page.screenshot({ path: join(outDir, `${combo.name}-14-exercices.png`) });
    await act("exercices : un muscle", () =>
      page.locator("svg[role=group] [role=button]").first().press("Enter"),
    );
    await act("exercices : chercher", () =>
      page.locator("[aria-label='Chercher un exercice']").fill("zzz"),
    );

    await page.goto(hashUrl(baseUrl, "/studio/profil"));
    await page.locator("[data-testid=facts]").waitFor();
    await page.screenshot({ path: join(outDir, `${combo.name}-15-profil.png`), fullPage: true });
    await act("profil : copier la liste", () =>
      page.locator("[data-testid=copy]").dispatchEvent("click"),
    );
    // `click()` fait défiler avant de toucher : on mesurerait le défilement, pas la page.
    for (const [action, id] of [
      ["toi", "edit-toi"],
      ["pesées", "edit-poids"],
      ["rendez-vous", "edit-rdv"],
      ["matériel", "edit-materiel"],
    ]) {
      await act(`profil : volet ${action}`, () =>
        page.locator(`[data-testid=${id}]`).dispatchEvent("click"),
      );
      if (id === "edit-materiel")
        await page.screenshot({ path: join(outDir, `${combo.name}-15-materiel.png`) });
      await act(`profil : fermer ${action}`, () =>
        page.locator("[data-testid=pane-close]").dispatchEvent("click"),
      );
    }
    await act("profil : un trimestre", () =>
      page.locator("[data-testid=quarter]").first().dispatchEvent("click"),
    );
    await act("profil : une famille de moins", () =>
      page.locator("[data-testid=family-gene]").dispatchEvent("click"),
    );
    // Déplier pousse la suite : la rangée touchée, elle, reste en place.
    await page.locator("[data-testid=spot-row]").first().click();
    const second = page.locator("[data-testid=spot-row]").nth(1);
    // Au milieu de l'écran : tout en haut, la page n'a rien à remonter.
    await second.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const wasAt = (await second.boundingBox())!.y;
    await second.dispatchEvent("click");
    await page.waitForTimeout(200);
    const moved = Math.round((await second.boundingBox())!.y - wasAt);
    if (moved) problems.push(`${name} · ouvrir un autre endroit · sa rangée bouge de ${moved} px`);

    await page.goto(hashUrl(baseUrl, "/studio/objectifs"));
    const goals = page.locator("[data-testid=goal-row]");
    await page.locator("[data-testid=goal]").waitFor();
    await page.screenshot({ path: join(outDir, `${combo.name}-16-objectifs.png`), fullPage: true });
    for (const i of [1, 2, 3]) {
      await act(`objectifs : le ${i + 1}e`, async () => {
        await goals.nth(i).click();
        await page.locator(`[data-testid=goal-row][aria-current=page] >> nth=0`).waitFor();
      });
    }
    for (const [path, id, shot] of [
      ["/studio/objectifs/modifier", "save", "17-objectifs-modifier"],
      ["/studio/tests", "group", "18-tests"],
    ]) {
      await page.goto(hashUrl(baseUrl, path!));
      await page.locator(`[data-testid=${id}]`).first().waitFor();
      await page.screenshot({ path: join(outDir, `${combo.name}-${shot}.png`) });
    }
  } catch (e) {
    problems.push(`${name} · parcours arrêté : ${(e as Error).message.split("\n")[0]}`);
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
      for (let i = 0; i < PLANS.length; i += 3)
        parts.push(
          ...(await Promise.all(
            PLANS.slice(i, i + 3).map((c) => runPlan(browser, app.baseUrl, c, outDir)),
          )),
          ...(await Promise.all(
            PLANS.slice(i, i + 3).map((c) => runSeancePage(browser, app.baseUrl, c, outDir)),
          )),
          ...(await Promise.all(
            PLANS.slice(i, i + 3).map((c) => runDaysAndExercises(browser, app.baseUrl, c, outDir)),
          )),
        );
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
