// @vitest-environment jsdom
import { expect, test } from "vitest";
import { mount } from "@vue/test-utils";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import ProgrammeGrid from "./ProgrammeGrid.vue";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));
const demo = studio.programmes.find((p) => p.slug === "demo")!;

const cell = (w: ReturnType<typeof mount>, week: number, day: string) =>
  w.find(`[data-week="${week}"] [data-day="${day}"]`);

test("compacte par défaut : séances et clé, pas de doses ; « changé » sur la cellule touchée", () => {
  const w = mount(ProgrammeGrid, { props: { programme: demo, seances: studio.seances } });
  expect(w.find("[data-step]").exists()).toBe(false);
  expect(cell(w, 3, "lun").find('[data-testid="changed"]').exists()).toBe(true);
  expect(cell(w, 1, "lun").find('[data-testid="changed"]').exists()).toBe(false);
  expect(cell(w, 1, "lun").find("[data-key]").text()).toContain("clé");
});

test("semaine en cours surlignée", () => {
  const w = mount(ProgrammeGrid, {
    props: { programme: demo, seances: studio.seances, current: 2 },
  });
  expect(w.find('[data-week="2"]').attributes("aria-current")).toBe("date");
  expect(w.find('[data-week="1"]').attributes("aria-current")).toBeUndefined();
});

test("grille de la démo : semaine 3 lundi, planche « changé » à 2 × 40 s ; semaine 1 non", async () => {
  const w = mount(ProgrammeGrid, { props: { programme: demo, seances: studio.seances } });
  await w.find('[data-action="toggle-doses"]').trigger("click");

  const w3 = cell(w, 3, "lun");
  expect(w3.classes()).toContain("changed");
  const planche3 = w3.find('[data-step="planche"]');
  expect(planche3.text()).toContain("changé");
  expect(planche3.text()).toContain("2 × 40 s");

  const w1 = cell(w, 1, "lun");
  expect(w1.classes()).not.toContain("changed");
  expect(w1.text()).not.toContain("changé");
  expect(w1.find('[data-step="planche"]').text()).toContain("2 × 30 s");
});

test("erreurs de résolution affichées au-dessus de la grille", () => {
  const broken = structuredClone(demo);
  broken.blocks[1]!.changes.push({ seance: "renfo-demo", step: "absente", dose: { sets: 1 } });
  const w = mount(ProgrammeGrid, { props: { programme: broken, seances: studio.seances } });
  expect(w.find("[role=alert]").text()).toContain("étape renfo-demo/absente introuvable");
});
