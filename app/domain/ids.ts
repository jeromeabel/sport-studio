const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

const defaultRandom = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/** Identifiant d'étape : 6 caractères [a-z0-9]. */
export function newStepId(random: (n: number) => Uint8Array = defaultRandom): string {
  return Array.from(random(6), (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}
