import { ConseilFrontmatter, type Conseil } from "./conseil.ts";
import { variantIssues } from "./variant.ts";
import { bilanIssues, programmeKeyIssues, programmeTestIssues } from "./bilan.ts";
import { BundleReponse, ReponseFrontmatter, reponseKey } from "./reponses.ts";
import { renumberMap } from "./renumber.ts";
import { PARCOURS_SLUG, ParcoursList } from "./parcours.ts";
import { RepereFrontmatter, type Repere } from "./reperes.ts";
import { NoteError, parseNote, splitCues } from "./note.ts";
import {
  ExerciseFrontmatter,
  ProgrammeFrontmatter,
  SeanceFrontmatter,
  formatZodError,
  type Exercise,
  type Programme,
  type Seance,
} from "./schema.ts";

export type StudioFiles = { notes: { path: string; text: string }[]; images: Set<string> };
export type Studio = {
  exercises: Exercise[];
  seances: Seance[];
  programmes: Programme[];
  conseils: Conseil[];
  reperes?: Repere[];
  /** Réponses du coach (lot 17b) ; `slug` = nom du fichier, hors bundle. */
  reponses?: (BundleReponse & { slug: string })[];
  /** Parcours de footing (lot 26) ; absent sans `data/parcours/footing.md`. */
  parcours?: ParcoursList;
};

export const FOLDERS = [
  "catalogue",
  "data/catalogue",
  "data/seances",
  "data/programmes",
  "data/conseils",
  "data/reperes",
  "data/reponses",
  "data/parcours",
] as const;
type Folder = (typeof FOLDERS)[number];

const folderOf = (path: string): Folder | undefined =>
  FOLDERS.find((f) => path.startsWith(`${f}/`) && !path.slice(f.length + 1).includes("/"));

const slugOf = (path: string) => path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/, "");

type Parsed<T> = { ok: true; value: T } | { ok: false; errors: string[] };

function parseWith<T>(
  path: string,
  text: string,
  schema: {
    safeParse: (
      d: unknown,
    ) => { success: true; data: T } | { success: false; error: import("zod").ZodError };
  },
): Parsed<{ data: T; body: string }> {
  try {
    const { data, body } = parseNote(text);
    const r = schema.safeParse(data);
    if (!r.success) return { ok: false, errors: formatZodError(path, r.error) };
    return { ok: true, value: { data: r.data, body } };
  } catch (e) {
    if (e instanceof NoteError) return { ok: false, errors: [`${path} : ${e.message}`] };
    throw e;
  }
}

/** Slugs des séances dont une étape utilise l'exercice. */
export function usedBy(studio: Studio, slug: string): string[] {
  return studio.seances
    .filter((s) => s.phases.some((p) => p.steps.some((st) => st.slug === slug)))
    .map((s) => s.slug);
}

/** Slugs des séances (étape `repere:`) et des programmes (`tests`) qui citent le repère. */
export function repereUsedBy(studio: Studio, slug: string): string[] {
  const seances = studio.seances
    .filter((s) => s.phases.some((p) => p.steps.some((st) => st.repere === slug)))
    .map((s) => s.slug);
  const programmes = studio.programmes
    .filter((p) => p.tests?.some((t) => t.repere === slug))
    .map((p) => p.slug);
  return [...seances, ...programmes];
}

/** Libellés des tests dont une image est une posture de l'exercice. */
export function testsUsing(studio: Studio, slug: string): string[] {
  const images = new Set(
    studio.exercises.find((e) => e.slug === slug)?.postures.map((p) => p.image),
  );
  return (studio.reperes ?? [])
    .filter((r) => r.images?.some((i) => i !== null && images.has(i)))
    .map((r) => r.label);
}

/** Lit chaque note selon son dossier, puis contrôle placement, doublons, images et références. */
export function checkStudio(files: StudioFiles): { studio: Studio; errors: string[] } {
  const errors: string[] = [];
  const studio: Studio = { exercises: [], seances: [], programmes: [], conseils: [] };
  const exercisePaths = new Map<string, string>();
  const imageOwners = new Map<string, string>();
  const unreadable = new Set<string>();
  const unreadableSeances = new Set<string>();
  for (const image of files.images) {
    if (/\.PNG$/i.test(image) && !image.endsWith(".png")) {
      errors.push(`${image} : extension en minuscules attendue (.png)`);
    }
  }

  for (const { path, text } of files.notes) {
    const folder = folderOf(path);
    if (!folder || !path.endsWith(".md")) continue;
    const slug = slugOf(path);
    if (!/^[a-z0-9-]+$/.test(slug)) {
      errors.push(`${path} : nom de fichier invalide (a-z, 0-9, - seulement)`);
      continue;
    }

    if (folder === "catalogue" || folder === "data/catalogue") {
      const r = parseWith(path, text, ExerciseFrontmatter);
      if (!r.ok) {
        errors.push(...r.errors);
        unreadable.add(slug);
        continue;
      }
      const { data, body } = r.value;
      if (folder === "catalogue" && data.private) {
        errors.push(
          `${path} : exercice \`private: true\` interdit dans catalogue/ (public) ; sa place est data/catalogue/`,
        );
        unreadable.add(slug);
        continue;
      }
      if (folder === "data/catalogue" && !data.private) {
        errors.push(
          `${path} : exercice \`private: false\` dans data/catalogue/ ; lancer \`pnpm exo:publish ${slug}\``,
        );
        unreadable.add(slug);
        continue;
      }
      const first = exercisePaths.get(slug);
      if (first !== undefined) {
        errors.push(`exercice « ${slug} » en double : ${first} et ${path}`);
        continue;
      }
      exercisePaths.set(slug, path);
      const dir = path.slice(0, path.lastIndexOf("/"));
      const imageRe = new RegExp(`^${slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(-\\d+)?\\.png$`);
      for (const [i, posture] of data.postures.entries()) {
        if (!imageRe.test(posture.image)) {
          errors.push(
            `${path} : postures.${i}.image : « ${posture.image} » doit s'appeler ${slug}.png ou ${slug}-<n>.png`,
          );
        } else if (!files.images.has(`${dir}/${posture.image}`)) {
          errors.push(`${path} : postures.${i}.image : ${dir}/${posture.image} introuvable`);
        } else {
          const owner = imageOwners.get(posture.image);
          if (owner !== undefined && owner !== path) {
            errors.push(
              `image « ${posture.image} » revendiquée par deux exercices : ${owner} et ${path}`,
            );
          }
          imageOwners.set(posture.image, owner ?? path);
        }
      }
      const { cues, rest } = splitCues(body);
      studio.exercises.push({ ...data, slug, cues, notes: rest });
    } else if (folder === "data/seances") {
      const r = parseWith(path, text, SeanceFrontmatter);
      if (!r.ok) {
        errors.push(...r.errors);
        unreadableSeances.add(slug);
      } else studio.seances.push({ ...r.value.data, slug, notes: r.value.body });
    } else if (folder === "data/conseils") {
      const r = parseWith(path, text, ConseilFrontmatter);
      if (!r.ok) errors.push(...r.errors);
      else studio.conseils.push({ ...r.value.data, slug, notes: r.value.body });
    } else if (folder === "data/reponses") {
      const r = parseWith(path, text, ReponseFrontmatter);
      if (!r.ok) {
        errors.push(...r.errors);
        continue;
      }
      const reponse = BundleReponse.safeParse({ ...r.value.data, text: r.value.body.trim() });
      if (!reponse.success) {
        errors.push(...formatZodError(path, reponse.error));
        continue;
      }
      const twin = (studio.reponses ?? []).find((o) => reponseKey(o) === reponseKey(reponse.data));
      if (twin)
        errors.push(
          `${path} : déjà répondu par data/reponses/${twin.slug}.md (une réponse par note)`,
        );
      else (studio.reponses ??= []).push({ ...reponse.data, slug });
    } else if (folder === "data/reperes") {
      const r = parseWith(path, text, RepereFrontmatter);
      if (!r.ok) errors.push(...r.errors);
      else (studio.reperes ??= []).push({ ...r.value.data, slug });
    } else if (folder === "data/parcours") {
      if (slug !== PARCOURS_SLUG) {
        errors.push(`${path} : une seule note ici, ${PARCOURS_SLUG}.md`);
        continue;
      }
      const r = parseWith(path, text, ParcoursList);
      if (!r.ok) {
        errors.push(...r.errors);
        continue;
      }
      for (const [i, { carte }] of r.value.data.parcours.entries())
        if (carte && !files.images.has(`${folder}/${carte.image}`))
          errors.push(`${path} : parcours.${i}.carte : ${folder}/${carte.image} introuvable`);
      studio.parcours = r.value.data;
    } else {
      const r = parseWith(path, text, ProgrammeFrontmatter);
      if (!r.ok) errors.push(...r.errors);
      else studio.programmes.push({ ...r.value.data, slug, notes: r.value.body });
    }
  }

  for (const r of studio.reperes ?? []) {
    const at = `data/reperes/${r.slug}.md : `;
    if (r.kind === "palier" && r.debut !== undefined && r.debut > r.paliers.length)
      errors.push(`${at}debut : ${r.debut} pour ${r.paliers.length} paliers`);
    if (r.kind === "palier" && r.renumbers) {
      const ids = new Set<string>();
      for (const [i, rev] of r.renumbers.entries()) {
        if (ids.has(rev.id)) errors.push(`${at}renumbers.${i} : id « ${rev.id} » en double`);
        ids.add(rev.id);
        if (renumberMap(rev.avant, r.paliers) === null)
          errors.push(
            `${at}renumbers.${i} : « avant » doit reprendre les mêmes paliers dans un autre ordre (ajouts à la fin seulement)`,
          );
      }
    }
    if (r.depart && !r.images)
      errors.push(`${at}depart : images attendues (null pour un palier sans image)`);
    if (!r.images) continue;
    if (r.images.length !== r.paliers.length) {
      const n = r.images.length;
      errors.push(
        `${at}${n} image${n > 1 ? "s" : ""} pour ${r.paliers.length} palier${r.paliers.length > 1 ? "s" : ""}`,
      );
    }
    for (const [i, image] of r.images.entries()) {
      if (image !== null && !imageOwners.has(image)) {
        errors.push(`${at}images.${i} : « ${image} » introuvable dans le catalogue`);
      }
    }
  }

  const known = new Set(studio.exercises.map((e) => e.slug));
  const testMap = new Map((studio.reperes ?? []).map((r) => [r.slug, r]));
  for (const s of studio.seances) {
    for (const issue of bilanIssues(s, testMap))
      errors.push(`data/seances/${s.slug}.md : ${issue}`);
    for (const phase of s.phases) {
      for (const step of phase.steps) {
        if (step.slug !== undefined && !known.has(step.slug) && !unreadable.has(step.slug)) {
          errors.push(
            `data/seances/${s.slug}.md : étape ${step.id} : exercice « ${step.slug} » introuvable`,
          );
        }
      }
    }
  }

  const seanceSlugs = new Set(studio.seances.map((s) => s.slug));
  for (const v of studio.seances) {
    if (v.variantOf === undefined) continue;
    const at = `data/seances/${v.slug}.md : variantOf : `;
    const base = studio.seances.find((s) => s.slug === v.variantOf);
    if (v.variantOf === v.slug) errors.push(`${at}une séance ne peut pas être sa propre base`);
    else if (!base) {
      if (!unreadableSeances.has(v.variantOf)) {
        errors.push(`${at}séance « ${v.variantOf} » introuvable`);
      }
    } else if (base.variantOf !== undefined) {
      errors.push(`${at}« ${base.slug} » est elle-même une variante (une seule génération)`);
    } else {
      errors.push(...variantIssues(v, base).map((m) => `data/seances/${v.slug}.md : ${m}`));
    }
  }
  const departs = studio.seances.filter((v) => v.depart);
  if (departs.length > 1) {
    errors.push(
      `une seule séance « depart » est permise : ${departs.map((v) => `data/seances/${v.slug}.md`).join(", ")}`,
    );
  }
  for (const v of departs) {
    const at = `data/seances/${v.slug}.md : `;
    if (v.quick) errors.push(`${at}« depart » et « quick » ne vont pas ensemble`);
    if (v.daily) errors.push(`${at}« depart » et « daily » ne vont pas ensemble`);
    if (v.phases.some((ph) => ph.steps.some((st) => st.repere !== undefined))) {
      errors.push(`${at}le bilan de départ n'a pas d'étape de test (l'appli les ajoute)`);
    }
  }
  const departSlugs = new Set(departs.map((v) => v.slug));
  for (const p of studio.programmes) {
    for (const m of programmeTestIssues(p.tests, testMap))
      errors.push(`data/programmes/${p.slug}.md : ${m}`);
    for (const m of programmeKeyIssues(p.cles, testMap))
      errors.push(`data/programmes/${p.slug}.md : ${m}`);
    p.blocks.forEach((block, bi) => {
      for (const [day, plan] of Object.entries(block.days)) {
        for (const item of plan?.items ?? []) {
          if ("seance" in item && departSlugs.has(item.seance)) {
            errors.push(
              `data/programmes/${p.slug}.md : blocks.${bi}.days.${day} : séance « ${item.seance} » est le bilan de départ, aucun programme ne la cite`,
            );
          }
          if (
            "seance" in item &&
            !seanceSlugs.has(item.seance) &&
            !unreadableSeances.has(item.seance)
          ) {
            errors.push(
              `data/programmes/${p.slug}.md : blocks.${bi}.days.${day} : séance « ${item.seance} » introuvable`,
            );
          }
        }
      }
    });
  }

  const seanceKnown = new Set(studio.seances.map((s) => s.slug));
  for (const c of studio.conseils) {
    const [kind, target, ok] =
      "exercice" in c.anchor
        ? (["exercice", c.anchor.exercice, known.has(c.anchor.exercice)] as const)
        : (["séance", c.anchor.seance, seanceKnown.has(c.anchor.seance)] as const);
    const cascade = kind === "exercice" ? unreadable.has(target) : unreadableSeances.has(target);
    if (!ok && !cascade) {
      errors.push(`data/conseils/${c.slug}.md : anchor : ${kind} « ${target} » introuvable`);
    }
  }

  return { studio, errors };
}
