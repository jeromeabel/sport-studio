import { CUE_WORDS, cueParts, type CueWord } from "./cue.ts";
import type { Exercise, Seance } from "./schema.ts";

const MIN_CUES = 4;
const MAX_CUES = 7;

/** Ce qu'un nom ne porte pas : tiret long, numéro cerclé, parenthèse, barre, « actif / passif ». */
const NAME_REFUSED = [
  /—/u,
  /[①-⑨]/u,
  /\(/u,
  /(?<!\d)\/|\/(?!\d)/u,
  /(?<!\p{L})(?:acti(?:f|ve)|passi(?:f|ve))s?(?!\p{L})/iu,
];

/** Le Geste d'un exercice tenu dit de tenir, ou de continuer jusqu'au bout. */
const HOLDS = /(?<!\p{L})(?:tenir|rester)(?!\p{L})|jusqu['’]à la fin du temps/iu;

const fold = (text: string): string =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function nameFaults(what: string, name: string): string[] {
  return NAME_REFUSED.flatMap((re) => {
    const found = re.exec(name)?.[0];
    return found === undefined ? [] : [`${what} : « ${found} » à retirer`];
  });
}

function cueFaults(cues: string[]): string[] {
  const faults: string[] = [];
  const words: CueWord[] = [];
  for (const cue of cues) {
    const { word } = cueParts(cue);
    if (word) words.push(word);
    else faults.push(`consigne hors du cadre : « ${cue} »`);
  }
  if (words.length === 0) return ["consignes à reprendre : aucun des neuf mots du cadre"];
  const repeated = new Set(words.filter((w, i) => words.indexOf(w) !== i));
  for (const w of repeated) faults.push(`consignes : « ${w} » répété`);
  const ranks = [...new Set(words)].map((w) => CUE_WORDS.indexOf(w));
  if (ranks.some((r, i) => i > 0 && r < ranks[i - 1]!))
    faults.push("consignes : ordre du cadre à suivre");
  if (cues.length < MIN_CUES || cues.length > MAX_CUES)
    faults.push(`consignes : ${cues.length} lignes, ${MIN_CUES} à ${MAX_CUES} attendues`);
  for (const w of ["Départ", "Geste"] as const)
    if (!words.includes(w)) faults.push(`consignes : « ${w} » absent`);
  return faults;
}

function holdFaults({ dose, cues }: Exercise): string[] {
  if (dose?.hold === undefined || dose.reps !== undefined) return [];
  const geste = cues.map(cueParts).find((c) => c.word === "Geste");
  return geste && !HOLDS.test(geste.text)
    ? ["geste : dire de tenir, de rester ou de continuer jusqu'à la fin du temps"]
    : [];
}

/** Aucun geste de `MOVEMENTS` ne décrit un travail de la main. */
function movementFaults({ type, movement, zones }: Exercise): string[] {
  const hand = zones.some((z) => fold(z) === "mains");
  return type === "renfo" && movement === undefined && !hand ? ["geste absent"] : [];
}

/** Ce qui s'écarte des règles d'écriture d'une note d'exercice (skill `catalogue`). */
export function exerciseFaults(e: Exercise): string[] {
  return [
    ...nameFaults("nom", e.name),
    ...cueFaults(e.cues),
    ...holdFaults(e),
    ...movementFaults(e),
  ];
}

/** Même texte (casse et accents ignorés) porté par plusieurs slugs. */
function shared(what: string, entries: { slug: string; text: string }[]): string[] {
  const groups = new Map<string, { text: string; slugs: Set<string> }>();
  for (const { slug, text } of entries) {
    const key = fold(text);
    const group = groups.get(key) ?? { text, slugs: new Set<string>() };
    group.slugs.add(slug);
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter((g) => g.slugs.size > 1)
    .map((g) => `${[...g.slugs].join(", ")} : même ${what} « ${g.text} »`);
}

export function sameNameFaults(exercises: Exercise[]): string[] {
  return shared(
    "nom",
    exercises.map((e) => ({ slug: e.slug, text: e.name })),
  );
}

/** Étapes qui citent un exercice du catalogue, avec le nom actuel de celui-ci. */
function citedSteps(seances: Seance[], exercises: Exercise[]) {
  const names = new Map(exercises.map((e) => [e.slug, e.name]));
  return seances.flatMap((s) =>
    s.phases.flatMap((p) =>
      p.steps.flatMap(({ id, slug, label }) => {
        const name = slug === undefined ? undefined : names.get(slug);
        return slug === undefined || name === undefined
          ? []
          : [{ where: `${s.slug}#${id}`, slug, label, name }];
      }),
    ),
  );
}

/**
 * Libellés qui ne reprennent pas le nom de l'exercice : une version voulue (« Pompes au mur ») ou un
 * ancien nom oublié. À relire, jamais compté comme un défaut.
 */
export function labelsToReview(seances: Seance[], exercises: Exercise[]): string[] {
  return citedSteps(seances, exercises)
    .filter(({ label, name }) => label !== name)
    .map(({ where, label, name }) => `${where} : libellé « ${label} », nom « ${name} »`);
}

/** Libellés des étapes qui citent un exercice : règle du nom, un libellé par exercice. */
export function labelFaults(seances: Seance[], exercises: Exercise[]): string[] {
  const steps = citedSteps(seances, exercises);
  return [
    ...steps.flatMap(({ where, label }) =>
      nameFaults("libellé", label).map((fault) => `${where} : ${fault}`),
    ),
    ...shared(
      "libellé",
      steps.map(({ slug, label }) => ({ slug, text: label })),
    ),
  ];
}

/** Tout le catalogue et ses libellés ; `exercises` = nombre de notes à reprendre. */
export function catalogueFaults(studio: { exercises: Exercise[]; seances: Seance[] }): {
  lines: string[];
  exercises: number;
} {
  const perNote = studio.exercises.map((e) => exerciseFaults(e).map((f) => `${e.slug} : ${f}`));
  return {
    lines: [
      ...perNote.flat(),
      ...sameNameFaults(studio.exercises),
      ...labelFaults(studio.seances, studio.exercises),
    ],
    exercises: perNote.filter((faults) => faults.length > 0).length,
  };
}
