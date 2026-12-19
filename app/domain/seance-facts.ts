import { EQUIPMENT_LABELS } from "./kit.ts";
import { EQUIPMENT, type Equipment } from "./schema.ts";

/** Une tuile de la fiche séance : valeur en gras, libellé court dessous. */
export type SeanceFact = {
  id: "duree" | "exercices" | "tests" | "materiel" | "faits" | "douleur";
  value: string;
  label: string;
};

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Tuiles de la fiche séance (durée, exercices, matériel), seulement celles qui sont connues :
 * pas de durée → pas de tuile ; aucune étape ce jour-là → pas de compte ; sans matériel → rien.
 * Matériel : le premier (ordre de `EQUIPMENT`), « + N » s'il y en a d'autres.
 */
export function seanceFacts(a: {
  minutes?: number | undefined;
  /** Étapes qui ne sont pas des tests. */
  steps: number;
  tests?: number;
  equipment: Equipment[];
}): SeanceFact[] {
  const out: SeanceFact[] = [];
  if (a.minutes !== undefined) out.push({ id: "duree", value: `${a.minutes} min`, label: "Durée" });
  if (a.steps > 0)
    out.push({
      id: "exercices",
      value: String(a.steps),
      label: a.steps > 1 ? "Exercices" : "Exercice",
    });
  if (a.tests)
    out.push({
      id: "tests",
      value: String(a.tests),
      label: a.tests > 1 ? "Tests" : "Test",
    });
  const kit = EQUIPMENT.filter((e) => a.equipment.includes(e));
  const first = kit[0];
  if (first !== undefined)
    out.push({
      id: "materiel",
      value: capital(EQUIPMENT_LABELS[first]) + (kit.length > 1 ? ` + ${kit.length - 1}` : ""),
      label: "Matériel",
    });
  return out;
}

/**
 * « Fait » sur la fiche (aujourd'hui seulement) : une pause se compte, toujours offerte ;
 * une séance « chaque jour » ou secondaire du jour, tant qu'elle n'est pas faite. Jamais pour
 * l'élément principal (la carte du jour le porte) ni pour une séance hors du jour.
 */
export function offersAlreadyDone(a: {
  quick: boolean;
  daily: boolean;
  secondary: boolean;
  main: boolean;
  done: boolean;
}): boolean {
  if (a.quick) return true;
  if (a.main) return false;
  return (a.daily || a.secondary) && !a.done;
}
