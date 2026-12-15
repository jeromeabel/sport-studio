// @vitest-environment jsdom
import { expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import ProgrammeGrid from "./ProgrammeGrid.vue";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));
const demo = studio.programmes.find((p) => p.slug === "demo")!;

const grid = (over: { open?: string; today?: string; fromWeek?: number } = {}, programme = demo) =>
  mount(ProgrammeGrid, {
    props: { programme, seances: studio.seances, today: "2026-12-03", ...over },
  });
const cell = (w: ReturnType<typeof grid>, date: string) => w.find(`[data-date="${date}"]`);

test("colonnes Lun → Dim, une ligne par semaine avec ses dates, groupées par bloc", () => {
  const w = grid();
  expect(w.findAll("thead th").map((th) => th.text())).toEqual([
    "",
    "Lun",
    "Mar",
    "Mer",
    "Jeu",
    "Ven",
    "Sam",
    "Dim",
  ]);
  expect(w.findAll("[data-week]").map((r) => r.find("th").text())).toEqual([
    "S1 30 nov. – 6 déc.",
    "S2 7 – 13 déc.",
    "S3 14 – 20 déc.",
    "S4 21 – 27 déc.",
  ]);
  expect(w.findAll("[data-block]").map((b) => b.text())).toEqual([
    "Bloc 1 · semaines 1 et 2",
    "Bloc 2 · semaine 3 · 1 changement",
    "Bloc 3 · semaine 4",
  ]);
});

test("case : titre de la clé et optionnels ; jour vide « Rien de prévu »", () => {
  const w = grid();
  expect(cell(w, "2026-12-03").text()).toContain("Renfo démo");
  expect(cell(w, "2026-12-03").text()).toContain("+ Pause");
  expect(cell(w, "2026-12-02").text()).toContain("Marche 30 min");
  expect(cell(w, "2026-12-01").attributes("aria-label")).toBe("Rien de prévu");
});

test("marques : aujourd'hui, « changé » (dose changée par le bloc), jour ouvert", () => {
  const w = grid({ open: "2026-12-14" });
  expect(cell(w, "2026-12-03").attributes("aria-current")).toBe("date");
  expect(cell(w, "2026-11-30").attributes("aria-current")).toBeUndefined();
  expect(cell(w, "2026-12-14").text()).toContain("changé");
  expect(cell(w, "2026-12-24").text()).not.toContain("changé");
  expect(cell(w, "2026-11-30").text()).not.toContain("changé");
  expect(cell(w, "2026-12-14").attributes("aria-pressed")).toBe("true");
  expect(cell(w, "2026-11-30").attributes("aria-pressed")).toBe("false");
  expect(w.find('[data-week="1"]').attributes("aria-current")).toBe("date");
  expect(w.find('[data-week="2"]').attributes("aria-current")).toBeUndefined();
});

test("légende et consigne ; clic sur une case → open(date)", async () => {
  const w = grid();
  const legend = w.find("[data-testid=legend]").text();
  for (const t of ["aujourd'hui", "dose changée par le bloc", "jour ouvert"]) {
    expect(legend).toContain(t);
  }
  expect(legend).toContain("Cliquer un jour pour l'ouvrir");
  await cell(w, "2026-12-01").trigger("click");
  expect(w.emitted("open")).toEqual([["2026-12-01"]]);
});

test("clic sur le jour ouvert → open(null) : il se ferme", async () => {
  const w = grid({ open: "2026-12-01" });
  await cell(w, "2026-12-01").trigger("click");
  expect(w.emitted("open")).toEqual([[null]]);
});

test("erreurs de résolution affichées au-dessus de la grille", () => {
  const broken = structuredClone(demo);
  broken.blocks[1]!.changes.push({ seance: "renfo-demo", step: "absente", dose: { sets: 1 } });
  const w = grid({}, broken);
  expect(w.find("[role=alert]").text()).toContain("étape renfo-demo/absente introuvable");
});

test("fromWeek : les semaines proposées portent la marque « proposé », pas les gardées", () => {
  const w = grid({ fromWeek: 4 });
  const marked = w.findAll("[data-week]").map((r) => r.attributes("data-proposed") !== undefined);
  expect(marked).toEqual([false, false, false, true]);
  expect(w.find('[data-week="4"]').text()).toContain("proposé");
  expect(w.find("[data-testid=legend]").text()).toContain("semaine proposée");
});

test("sans fromWeek : aucune marque « proposé »", () => {
  const w = grid();
  expect(w.findAll("[data-proposed]")).toHaveLength(0);
  expect(w.find("[data-testid=legend]").text()).not.toContain("semaine proposée");
});
