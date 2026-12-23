import { computed, ref, shallowRef, toRaw, watch } from "vue";
import { defineStore } from "pinia";
import { newStepId } from "../../domain/ids";
import { deskStep, insertStep, moveStepTo, phaseFor, replaceStep } from "../../domain/replace-step";
import type { Repere } from "../../domain/reperes";
import type { Exercise, Step } from "../../domain/schema";
import { allStepIds, removeStep as withoutStep } from "../../domain/seance-edit";
import { availableFor } from "../../domain/exercise-filter";
import { seanceMissing } from "../../domain/materiel";
import { useColumns } from "./columns";
import { useSeanceDrafts, type DeskEntry } from "./seance-drafts";
import type { SeanceForm } from "./seance";
import { useStudioStore } from "./store";

/** Ce qu'on tire à la souris : une étape de la séance, ou un exercice (un test) de la droite. */
export type Dragged =
  | { kind: "step"; id: string }
  | { kind: "exercise"; slug: string }
  | { kind: "test"; slug: string };
export type Place = { phase: number; index: number };

/** Ce que les trois colonnes partagent : séance au centre, remplacement en cours, fiche ouverte. */
export const useDesk = defineStore("studio-desk", () => {
  const drafts = useSeanceDrafts();
  const store = useStudioStore();
  const columns = useColumns();

  const slug = ref<string | null>(null);
  const replacing = ref<string | null>(null);
  /** Étape à montrer et où poser le focus (ajoutée, remplacée, ou visée par un lien). */
  const shownStep = ref<string | null>(null);
  /** Seule rangée dont la dose se règle ; les autres se lisent. */
  const chosen = ref<string | null>(null);
  /** Phase où tombent les exercices pris à droite ; `null` = celle qui va à chaque exercice. */
  const adding = shallowRef<{ phase: number } | null>(null);
  /** Exercice dont la fiche est ouverte à droite. */
  const sheet = ref<string | null>(null);
  const dragged = shallowRef<Dragged | null>(null);
  /** Exercice dont on écrit la consigne (dialogue). */
  const consigne = ref<string | null>(null);
  /** Dialogue « Nouvelle séance » ; `from` = séance à copier. */
  const creating = ref<{ from: string | null } | null>(null);

  const entry = computed<DeskEntry | null>(() =>
    slug.value ? (drafts.entries[slug.value] ?? null) : null,
  );
  const form = computed<SeanceForm | null>(() => entry.value?.draft.form ?? null);

  function open(next: string | null): void {
    if (next === slug.value) return;
    stopReplace();
    stopAdding();
    sheet.value = null;
    shownStep.value = null;
    chosen.value = null;
    slug.value = next;
  }

  const edit = (
    fn: (f: SeanceForm) => SeanceForm,
    o?: { toast?: string; merge?: string },
  ): void => {
    if (slug.value) drafts.editForm(slug.value, fn, o);
  };

  const editStep = (
    id: string,
    fn: (s: Step) => Step,
    o?: { toast?: string; merge?: string },
  ): void =>
    edit(
      (f) => ({
        ...f,
        phases: f.phases.map((p) =>
          p.steps.some((s) => s.id === id)
            ? { ...p, steps: p.steps.map((s) => (s.id === id ? fn(s) : s)) }
            : p,
        ),
      }),
      o,
    );

  /** Matériel à portée de la séance ouverte ; `null` = matériel pas décrit, donc ni filtre ni alerte. */
  const available = computed(() =>
    availableFor(
      store.state ? toRaw(store.state).materiel.value : null,
      entry.value?.draft.dehors ?? false,
    ),
  );
  /** Ce qui manque, par étape. */
  const missing = computed<Record<string, string[]>>(() => {
    if (!store.state || !form.value || !available.value) return {};
    return Object.fromEntries(
      seanceMissing(form.value, toRaw(store.state).studio, available.value).map((m) => [
        m.step,
        m.missing,
      ]),
    );
  });

  function removeStep(id: string): void {
    const f = form.value;
    const phase = f?.phases.find((p) => p.steps.some((s) => s.id === id));
    if (!f || !phase) return;
    const at = phase.steps.findIndex((s) => s.id === id);
    if (replacing.value === id) stopReplace();
    edit((form) => ({ ...form, ...withoutStep(form, id) }), {
      toast: `${phase.steps[at]!.label} : retiré.`,
    });
    // Le focus passe au voisin, jamais perdu en haut de page.
    shownStep.value = (phase.steps[at + 1] ?? phase.steps[at - 1])?.id ?? null;
  }

  function put(step: Step, name: string, type: Exercise["type"], at?: Place): void {
    const f = form.value;
    if (!f) return;
    let place = at;
    const phase = adding.value?.phase;
    if (!place && phase !== undefined && f.phases[phase]) {
      place = { phase, index: f.phases[phase].steps.length };
    }
    if (!place) {
      const wanted = phaseFor(f.phases, { type });
      const free = step.repere ? f.phases.findIndex((p) => !p.rounds) : wanted;
      const phase = step.repere && !f.phases[wanted]?.rounds ? wanted : free;
      place = { phase, index: f.phases[phase]?.steps.length ?? 0 };
    }
    const next = insertStep(f, place.phase, place.index, step);
    if (!next) {
      drafts.notify("Un test ne se fait pas dans une phase en tours.", slug.value);
      return;
    }
    edit((form) => ({ ...form, ...next }), {
      toast: `${name} : ajouté dans « ${f.phases[place.phase]!.title} ».`,
    });
    shownStep.value = step.id;
  }

  function addExercise(e: Exercise, at?: Place): void {
    if (form.value) put(deskStep(toRaw(e), allStepIds(form.value)), e.name, e.type, at);
  }
  function addTest(r: Pick<Repere, "slug" | "label">, at?: Place): void {
    if (!form.value) return;
    const ids = allStepIds(form.value);
    let id = newStepId();
    while (ids.has(id)) id = newStepId();
    put({ id, repere: r.slug, label: r.label }, r.label, "renfo", at);
  }

  /** « Ajouter un exercice » d'une phase : la droite s'ouvre et vise cette phase. */
  function startAdding(phase: number): void {
    stopReplace();
    sheet.value = null;
    adding.value = { phase };
    columns.lendRight();
  }
  function stopAdding(): void {
    if (adding.value === null) return;
    adding.value = null;
    columns.giveBackRight();
  }
  // La phase est visée par son rang : phases ajoutées, retirées ou déplacées (« Annuler »
  // compris), on ne vise plus rien. Un titre changé ne compte pas.
  watch(
    () => form.value?.phases.map((p) => p.title) ?? [],
    (now, was) => {
      const moved =
        now.some((t, i) => t !== was[i]) &&
        [...now].sort().join("\n") === [...was].sort().join("\n");
      if (now.length !== was.length || moved) stopAdding();
    },
    { flush: "sync" },
  );

  function startReplace(id: string): void {
    adding.value = null;
    chosen.value = id;
    replacing.value = id;
    sheet.value = null;
    columns.lendRight();
  }
  function stopReplace(): void {
    if (replacing.value === null) return;
    replacing.value = null;
    columns.giveBackRight();
  }
  function replaceWith(e: Exercise): void {
    const id = replacing.value;
    const f = form.value;
    if (!id || !f) return;
    const old = f.phases.flatMap((p) => p.steps).find((s) => s.id === id);
    const done = replaceStep(f, id, toRaw(e));
    stopReplace();
    if (!done || !old) return;
    edit((form) => ({ ...form, ...done.seance }), { toast: `${old.label} → ${e.name}.` });
    shownStep.value = done.id;
  }

  /** Lâcher à cette place ce qui est tiré. */
  function drop(at: Place): void {
    const what = dragged.value;
    dragged.value = null;
    const f = form.value;
    const studio = store.state ? toRaw(store.state).studio : null;
    if (!what || !f || !studio) return;
    if (what.kind === "exercise") {
      const e = studio.exercises.find((x) => x.slug === what.slug);
      if (e) addExercise(e, at);
      return;
    }
    if (what.kind === "test") {
      const r = studio.reperes?.find((x) => x.slug === what.slug);
      if (r) addTest(r, at);
      return;
    }
    const from = f.phases.findIndex((p) => p.steps.some((s) => s.id === what.id));
    const index = f.phases[from]?.steps.findIndex((s) => s.id === what.id) ?? -1;
    if (from === at.phase && (at.index === index || at.index === index + 1)) return;
    const next = moveStepTo(f, what.id, at.phase, at.index);
    if (!next) {
      drafts.notify("Un test ne se fait pas dans une phase en tours.", slug.value);
      return;
    }
    const label = f.phases[from]!.steps[index]!.label;
    edit((form) => ({ ...form, ...next }), { toast: `${label} : déplacé.` });
  }

  return {
    slug,
    replacing,
    shownStep,
    sheet,
    chosen,
    adding,
    dragged,
    creating,
    consigne,
    entry,
    form,
    available,
    missing,
    open,
    edit,
    editStep,
    removeStep,
    addExercise,
    addTest,
    startAdding,
    stopAdding,
    startReplace,
    stopReplace,
    replaceWith,
    drop,
  };
});
