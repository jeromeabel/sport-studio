import { loadText, seanceLoad } from "../../domain/coverage";
import type { Exercise } from "../../domain/schema";
import { formProgramme } from "./programme";
import { draftForm, type ProgrammeEntry } from "./programme-drafts";
import type { SeanceForm } from "./seance";

/**
 * Ce que l'écran montre, écrit pour Claude, brouillon compris. Un écran de la rubrique Moi ne
 * donne que son nom : aucun texte du profil ne part d'ici.
 */
const json = (title: string, value: unknown): string => `${title}\n${JSON.stringify(value)}`;

export function seanceScreen(form: SeanceForm, exercises: readonly Exercise[]): string {
  const load = loadText(seanceLoad(form, exercises));
  return [
    json("Séance ouverte, telle qu'à l'écran (peut-être pas encore enregistrée) :", form),
    load ? `Séries par geste, échauffement exclu : ${load}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export const programmeScreen = (entry: ProgrammeEntry): string =>
  json(
    "Programme ouvert, tel qu'à l'écran (peut-être pas encore enregistré) :",
    formProgramme(draftForm(entry.draft), entry.slug),
  );

export const exerciseScreen = (e: Exercise): string =>
  json("Exercice ouvert :", {
    slug: e.slug,
    name: e.name,
    type: e.type,
    movement: e.movement,
    muscles: e.muscles,
    zones: e.zones,
    equipment: e.equipment,
    dose: e.dose,
    cues: e.cues,
  });
