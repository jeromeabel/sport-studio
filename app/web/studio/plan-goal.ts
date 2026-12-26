/** Objectif à mettre en avant à la prochaine ouverture du plan : gardé en mémoire, jamais dans l'adresse. */
let asked: string | null = null;

export const askGoal = (id: string): void => void (asked = id);
export function takeGoal(): string | null {
  const id = asked;
  asked = null;
  return id;
}
