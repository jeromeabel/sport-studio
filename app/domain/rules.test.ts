import { describe, expect, it } from "vitest";
import { checkProgramme, checkSeance, isHardLegStep, phaseRole, type Warning } from "./rules.ts";
import type {
  Day,
  Exercise,
  ProgrammeFrontmatter,
  Seance,
  SeanceFrontmatter,
  Step,
} from "./schema.ts";

const exo = (slug: string, type: Exercise["type"], zones: string[] = []): Exercise => ({
  slug,
  name: slug,
  type,
  zones,
  equipment: [],
  postures: [{ image: `${slug}.png`, label: slug }],
  private: false,
  cues: [],
  notes: "",
});

const exercises = [
  exo("etirement", "souplesse"),
  exo("mobil", "mobilite"),
  exo("pont", "renfo", ["Fessiers"]),
  exo("pompes", "renfo", ["pectoraux"]),
  exo("gainage", "renfo", []),
  exo("course", "cardio", ["jambes"]),
  exo("velo-sal", "cardio", ["épaules"]),
  exo("unipodal", "equilibre", ["jambes"]),
];

const seance = (phases: { title: string; steps?: Step[] }[]): SeanceFrontmatter => ({
  title: "S",
  phases: phases.map((p) => ({ title: p.title, steps: p.steps ?? [] })),
});

const step = (over: Partial<Step> & { id: string }): Step => ({ label: "Étape", ...over });

describe("phaseRole", () => {
  it("déduit le rôle du titre", () => {
    expect(phaseRole("Échauffement")).toBe("warmup");
    expect(phaseRole("ECHAUFFEMENT doux")).toBe("warmup");
    expect(phaseRole("Retour au calme")).toBe("cooldown");
    expect(phaseRole("Mardi matin")).toBe("body");
  });
});

describe("checkSeance : ordre", () => {
  it("signale corps avant échauffement", () => {
    const w = checkSeance(seance([{ title: "Corps" }, { title: "Échauffement" }]), []);
    expect(w).toEqual([
      {
        path: "phase:1",
        text: "Phase « Échauffement » : ordre habituel échauffement → corps → retour au calme.",
      },
    ]);
  });
  it("signale le corps après le retour au calme", () => {
    const w = checkSeance(seance([{ title: "Retour au calme" }, { title: "Corps" }]), []);
    expect(w.map((x) => x.path)).toEqual(["phase:1"]);
  });
  it("ordre correct ou phase unique : rien", () => {
    expect(
      checkSeance(
        seance([{ title: "Échauffement" }, { title: "Corps" }, { title: "Retour au calme" }]),
        [],
      ),
    ).toEqual([]);
    expect(checkSeance(seance([{ title: "Corps" }]), [])).toEqual([]);
  });
});

describe("checkSeance : tenue passive", () => {
  const two = (s: Step, last = false) =>
    seance(
      last
        ? [{ title: "Corps" }, { title: "Fin", steps: [s] }]
        : [{ title: "Corps", steps: [s] }, { title: "Retour au calme" }],
    );
  const passive = step({ id: "pas-1", slug: "etirement", label: "Ischios", dose: { hold: 30 } });

  it("signale avant le retour au calme", () => {
    expect(checkSeance(two(passive), exercises)).toEqual([
      {
        path: "step:pas-1",
        text: "« Ischios » : tenue passive de 30 s avant le retour au calme ; plutôt en fin de séance, à chaud.",
      },
    ]);
  });
  it("rien en dernière phase", () => {
    expect(checkSeance(two(passive, true), exercises)).toEqual([]);
  });
  it("rien si la borne basse est sous 20 s", () => {
    expect(checkSeance(two({ ...passive, dose: { hold: [15, 25] } }), exercises)).toEqual([]);
    expect(checkSeance(two({ ...passive, dose: { hold: 19 } }), exercises)).toEqual([]);
  });
  it("signale dès 20 s", () => {
    const w = checkSeance(two({ ...passive, dose: { hold: 25 } }), exercises);
    expect(w).toHaveLength(1);
    expect(w[0]!.text).toContain("25 s");
  });
  it("rien pour la mobilité, le texte seul, une étape en pause", () => {
    expect(checkSeance(two({ ...passive, slug: "mobil" }), exercises)).toEqual([]);
    expect(checkSeance(two({ ...passive, slug: undefined }), exercises)).toEqual([]);
    expect(checkSeance(two({ ...passive, status: "paused" }), exercises)).toEqual([]);
  });
});

describe("checkProgramme : 48 h jambes", () => {
  const legSeance: Seance = {
    ...seance([{ title: "Corps", steps: [step({ id: "leg-1", slug: "pont" })] }]),
    slug: "jambes",
    notes: "",
  };
  const upper: Seance = {
    ...seance([{ title: "Corps", steps: [step({ id: "up-1", slug: "pompes" })] }]),
    slug: "haut",
    notes: "",
  };
  const prog = (days: Partial<Record<Day, string>>) => {
    return {
      name: "P",
      start: "2026-01-05",
      weeks: 1,
      goal: "g",
      rules: [],
      blocks: [
        {
          weeks: 1,
          changes: [],
          days: Object.fromEntries(
            Object.entries(days).map(([d, s]) => [d, { items: [{ seance: s }] }]),
          ),
        },
      ],
    } as ProgrammeFrontmatter;
  };
  const run = (p: ProgrammeFrontmatter, s: Seance[] = [legSeance, upper]): Warning[] =>
    checkProgramme(p, s, exercises);

  it("deux jours d'affilée : avertit sur le second", () => {
    expect(run(prog({ mar: "jambes", mer: "jambes" }))).toEqual([
      {
        path: "day:0:mer",
        text: "Mardi et mercredi : deux charges dures jambes d'affilée ; viser 48 h entre les deux.",
      },
    ]);
  });
  it("cardio jambes d'affilée : même avertissement que renfo", () => {
    const run2: Seance = {
      ...seance([{ title: "Corps", steps: [step({ id: "c-1", slug: "course" })] }]),
      slug: "course",
      notes: "",
    };
    expect(run(prog({ mar: "course", mer: "course" }), [run2])).toEqual([
      {
        path: "day:0:mer",
        text: "Mardi et mercredi : deux charges dures jambes d'affilée ; viser 48 h entre les deux.",
      },
    ]);
  });
  it("mar / jeu : rien", () => {
    expect(run(prog({ mar: "jambes", jeu: "jambes" }))).toEqual([]);
  });
  it("dim + lun du même bloc", () => {
    expect(run(prog({ dim: "jambes", lun: "jambes" })).map((w) => w.path)).toEqual(["day:0:lun"]);
  });
  it("étape limitée à mar : ne compte pas mercredi", () => {
    const s: Seance = {
      ...legSeance,
      phases: [{ title: "Corps", steps: [step({ id: "leg-1", slug: "pont", days: ["mar"] })] }],
    };
    expect(run(prog({ mar: "jambes", mer: "jambes" }), [s])).toEqual([]);
  });
  it("étape en pause ou sans slug : ne compte pas", () => {
    const withStep = (st: Step): Seance => ({
      ...legSeance,
      phases: [{ title: "Corps", steps: [st] }],
    });
    const p = prog({ mar: "jambes", mer: "jambes" });
    expect(run(p, [withStep(step({ id: "leg-1", slug: "pont", status: "paused" }))])).toEqual([]);
    expect(run(p, [withStep(step({ id: "leg-1" }))])).toEqual([]);
  });
  it("activité principale : ne compte pas", () => {
    const p = prog({ mar: "jambes" });
    p.blocks[0]!.days.mer = { items: [{ activity: "velo", label: "Vélo" }] };
    expect(run(p)).toEqual([]);
  });
  it("séance sans zone jambes ou zones vides : rien", () => {
    expect(run(prog({ mar: "haut", mer: "haut" }))).toEqual([]);
    const s: Seance = {
      ...legSeance,
      phases: [{ title: "Corps", steps: [step({ id: "g-1", slug: "gainage" })] }],
    };
    expect(run(prog({ mar: "jambes", mer: "jambes" }), [s])).toEqual([]);
  });
});

describe("isHardLegStep : cardio et équilibre", () => {
  const is = (slug: string) => isHardLegStep(step({ id: "x", slug }), "lun", exercises);
  it("cardio jambes : charge dure", () => expect(is("course")).toBe(true));
  it("équilibre jambes : non", () => expect(is("unipodal")).toBe(false));
  it("cardio hors jambes : non", () => expect(is("velo-sal")).toBe(false));
});
