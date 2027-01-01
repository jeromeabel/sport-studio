import { parseNote, serializeNote } from "./note.ts";

/** Une posture du fichier de suivi (`- [ ] n. \`label\` · \`pnpm exo:image …\` · modèle : …`). */
export type PostureItem = {
  /** `<slug>-<n>`, clé stable d'un lot. */
  key: string;
  /** Ligne de la case (à partir de 1). */
  line: number;
  slug: string;
  n: number;
  label: string;
  /** Image modèle (chemin relatif à la racine), ou `null` : posture décrite seulement. */
  model: string | null;
  /** Texte après « Posture : », sans la mention « [sans image modèle] ». */
  posture: string;
  done: boolean;
};

const ITEM =
  /^- \[( |x)\] (\d+)\. `([^`]+)` · `pnpm exo:image <png> ([a-z0-9-]+)(?: --posture (\d+))? --couleur` · modèle : (?:`([^`]+)`|aucune)/;
const POSTURE = /Posture : (.*)$/;

/** Toutes les postures du suivi, dans l'ordre du fichier ; la posture est lue dans le bloc qui suit la case. */
export function parsePending(md: string): PostureItem[] {
  const lines = md.split("\n");
  const out: PostureItem[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = ITEM.exec(lines[i]!);
    if (!m) continue;
    let posture = "";
    for (let j = i + 1; j < lines.length && j < i + 8; j++) {
      if (ITEM.test(lines[j]!)) break;
      const p = POSTURE.exec(lines[j]!);
      if (p) {
        posture = p[1]!.replace(/ \[sans image modèle\]/, "").trim();
        break;
      }
    }
    if (!posture) continue;
    const slug = m[4]!;
    const n = Number(m[5] ?? m[2]);
    out.push({
      key: `${slug}-${n}`,
      line: i + 1,
      slug,
      n,
      label: m[3]!,
      model: m[6] ?? null,
      posture,
      done: m[1] === "x",
    });
  }
  return out;
}

/**
 * Postures d'un lot relues dans le suivi : label, modèle, texte et ligne à jour (`keep`) ;
 * absente du suivi (case retirée `- [-]`) ou déjà cochée → `retired`.
 */
export function syncWithSuivi<T extends PostureItem>(
  items: T[],
  pending: PostureItem[],
): { keep: T[]; retired: T[] } {
  const open = new Map(pending.filter((p) => !p.done).map((p) => [p.key, p]));
  const keep: T[] = [];
  const retired: T[] = [];
  for (const item of items) {
    const p = open.get(item.key);
    if (!p) retired.push(item);
    else keep.push({ ...item, line: p.line, label: p.label, model: p.model, posture: p.posture });
  }
  return { keep, retired };
}

/**
 * Postures demandées par clé, dans l'ordre donné, même déjà passées dans un ancien lot.
 * Clé inconnue, déjà cochée ou en attente dans un lot envoyé (`waiting`, déjà payée) → erreur, rien de gardé.
 */
export function pickPostures(
  pending: PostureItem[],
  keys: string[],
  waiting: Set<string>,
): PostureItem[] {
  const open = new Map(pending.filter((p) => !p.done).map((p) => [p.key, p]));
  const done = new Set(pending.filter((p) => p.done).map((p) => p.key));
  const errors: string[] = [];
  const out: PostureItem[] = [];
  for (const key of new Set(keys)) {
    const item = open.get(key);
    if (!item) errors.push(`${key} : ${done.has(key) ? "déjà cochée" : "absente du suivi"}`);
    else if (waiting.has(key))
      errors.push(`${key} : en attente dans un lot envoyé (suivre d'abord)`);
    else out.push(item);
  }
  if (errors.length) throw new Error(errors.join("\n"));
  return out;
}

/** Coche la case de la ligne `line` ; refuse si ce n'est pas une case non cochée. */
export function checkItem(md: string, line: number): string {
  const lines = md.split("\n");
  const cur = lines[line - 1];
  if (cur === undefined || !cur.startsWith("- [ ] ") || !ITEM.test(cur))
    throw new Error(`ligne ${line} : pas une case de posture à cocher`);
  lines[line - 1] = cur.replace("- [ ] ", "- [x] ");
  return lines.join("\n");
}

const RULES = `Illustration d'exercice au poids du corps.
- Même personnage et même style que la 1re image jointe : homme adulte, cheveux châtains courts, t-shirt bleu, short gris foncé, baskets bleues ; dessin vectoriel propre, contour sombre fin, aplats de couleur avec ombrage doux.
- Une seule personne, une seule posture, corps entier dans le cadre. Jamais d'affiche, de planche, de grille, de carte, de bandeau ni de titre : une seule illustration.
- Une marge blanche tout autour : rien (bras, table, matériel) ne touche le bord de l'image, même en gros plan.
- Fond blanc pur uni (#FFFFFF), pas de sol, pas d'ombre portée, pas de décor.
- Jamais de texte, de lettres, de chiffres, de flèches, de logo ni de filigrane.
- Aucun blanc sur le personnage ni sur le matériel ; matériel (chaise, élastique, mur…) dans le même style, en gris clair.
- Respecter exactement les angles et positions décrits à la ligne « Posture ».`;

const FROM_MODEL =
  "2e image : image modèle. Recrée exactement sa posture (angles, appuis, côté, vue) dans le style de la 1re image, en ignorant ses couleurs, son style, son texte, ses flèches et toute autre figure.";

export type PromptPart = { kind: "text"; text: string } | { kind: "style" } | { kind: "model" };

/** Parties du message : règles, référence de style, image modèle éventuelle, ligne « Posture ». */
export function promptParts(item: PostureItem): PromptPart[] {
  const parts: PromptPart[] = [{ kind: "text", text: RULES }, { kind: "style" }];
  if (item.model) parts.push({ kind: "text", text: FROM_MODEL }, { kind: "model" });
  parts.push({ kind: "text", text: `Posture : ${item.posture}` });
  return parts;
}

/** `slug.png` → 1, `slug-3.png` → 3. */
export function postureNumber(image: string, slug: string): number {
  const m = new RegExp(`^${slug}-(\\d+)\\.png$`).exec(image);
  return m ? Number(m[1]) : 1;
}

/** Ajoute `{image, label}` à `postures[]`, rangé par numéro de posture ; déjà listée → note inchangée. */
export function addPosture(note: string, slug: string, image: string, label: string): string {
  const { data, body } = parseNote(note);
  const list = Array.isArray(data.postures)
    ? (data.postures as { image: string; label: string }[])
    : [];
  if (list.some((p) => p.image === image)) return note;
  const next = [...list, { image, label }].sort(
    (a, b) => postureNumber(a.image, slug) - postureNumber(b.image, slug),
  );
  return serializeNote({ ...data, postures: next }, body);
}

export type ModelChoice = "lite" | "flash";

export const MODELS: Record<ModelChoice, { id: string; usd: number }> = {
  lite: { id: "gemini-3.1-flash-lite-image", usd: 0.0336 },
  flash: { id: "gemini-3.1-flash-image", usd: 0.067 },
};

/** Coût estimé en dollars (image 1K ; le mode lot est à moitié prix). */
export function estimate(model: ModelChoice, count: number, batch: boolean): number {
  return MODELS[model].usd * count * (batch ? 0.5 : 1);
}
