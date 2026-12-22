import { computed, ref, shallowRef, toRaw } from "vue";
import { defineStore } from "pinia";
import { acceptProgramme, closeProposition, seanceFromProposition } from "./api";
import { ideaKey, openIdea, propositionPath } from "./ideas";
import { programmePath } from "./programme";
import { useProgrammeDrafts } from "./programme-drafts";
import { splitPropositions } from "./propositions";
import { TOAST_MS, useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";

export type Taken = { name: "studio-seance" | "studio-programme"; params: { slug: string } };

/** `timer` nul : les 6 s sont passées, l'écriture est partie. `base` : version refusée. */
type Leaving = { slug: string; base: string; timer: ReturnType<typeof setTimeout> | null };

/** Ce que l'on fait d'une idée du coach : la prendre, la garder, ou la refuser. */
export const useIdeas = defineStore("studio-ideas", () => {
  const store = useStudioStore();
  const seances = useSeanceDrafts();
  const programmes = useProgrammeDrafts();
  /** Refus en attente : 6 s pour changer d'avis, la proposition n'est pas encore touchée. */
  const leaving = shallowRef<Leaving | null>(null);
  const busy = ref(false);
  const error = shallowRef<{ slug: string; text: string } | null>(null);

  /** Toutes les idées ouvertes, bloquées comprises ; celle qu'on vient de refuser n'y est plus. */
  const open = computed(() =>
    store.state
      ? splitPropositions(toRaw(store.state).propositions).open.filter(
          (n) => n.slug !== leaving.value?.slug,
        )
      : [],
  );
  const kindOf = (slug: string) =>
    openIdea(store.state ? toRaw(store.state) : null, ideaKey(slug))?.kind ?? null;
  const isDirty = (slug: string): boolean =>
    seances.isDirty(ideaKey(slug)) || programmes.isDirty(ideaKey(slug));

  /** L'idée est rouverte, gardée ou prise : un refus encore en attente tombe. */
  function stay(slug: string): void {
    const l = leaving.value;
    if (l?.slug !== slug || l.timer === null) return;
    clearTimeout(l.timer);
    leaving.value = null;
    seances.dropUndo(ideaKey(slug));
  }

  /** Écrit la version à l'écran dans la proposition ; vrai s'il n'y avait rien à écrire. */
  async function keep(slug: string, force = false): Promise<boolean> {
    stay(slug);
    const key = ideaKey(slug);
    if (seances.get(key)) return seances.save(key, force);
    if (programmes.get(key)) return programmes.save(key, force);
    return true;
  }

  function freeName(slug: string): string {
    const state = toRaw(store.state!);
    const taken = new Set([
      ...state.studio.seances.map((s) => s.slug),
      ...Object.keys(seances.entries),
      ...state.invalid.map((n) => n.path.split("/").at(-1)!.replace(/\.md$/, "")),
    ]);
    let name = slug;
    for (let n = 2; taken.has(name); n++) name = `${slug}-${n}`;
    return name;
  }

  /** « Je prends » : la version à l'écran est enregistrée, puis acceptée. Rend où aller ensuite. */
  async function take(slug: string): Promise<Taken | null> {
    const note = store.state?.propositions.find((n) => n.slug === slug);
    const p = openIdea(store.state ? toRaw(store.state) : null, ideaKey(slug));
    if (!note || !p || busy.value || (p.kind !== "seance" && p.kind !== "programme")) return null;
    busy.value = true;
    error.value = null;
    try {
      if (!(await keep(slug, note.errors.length > 0))) return null;
      const base = store.version(propositionPath(slug)) ?? "";
      const wanted = p.kind === "seance" ? freeName(p.slug) : p.programme;
      const target = programmePath(p.kind === "programme" ? p.programme : "");
      const res =
        p.kind === "seance"
          ? await seanceFromProposition(slug, { base, slug: wanted })
          : await acceptProgramme(slug, {
              base,
              ...(p.complet ? {} : { programmeBase: store.version(target) ?? "" }),
            });
      if (!res.ok) {
        const moved = res.status === 409;
        if (moved) await store.load();
        error.value = {
          slug,
          text: moved
            ? "Une note a changé entre-temps. Relis l'idée, puis reprends-la."
            : [res.error, ...(res.errors ?? [])].join(" · "),
        };
        return null;
      }
      store.apply(res.data.state);
      if (p.kind === "seance" && wanted !== p.slug) {
        seances.notify(`Une séance portait déjà ce nom : celle-ci s'appelle « ${wanted} ».`);
      }
      return {
        name: p.kind === "seance" ? "studio-seance" : "studio-programme",
        params: { slug: res.data.slug },
      };
    } finally {
      busy.value = false;
    }
  }

  async function close({ slug, base }: Leaving): Promise<void> {
    if (leaving.value?.slug === slug) leaving.value = { slug, base, timer: null };
    const res = await closeProposition(slug, { base });
    if (leaving.value?.slug === slug) leaving.value = null;
    if (!res.ok) {
      await store.load();
      seances.notify("L'idée a changé entre-temps : elle est de nouveau dans la liste.");
      return;
    }
    seances.forget(ideaKey(slug));
    programmes.forget(ideaKey(slug));
    store.apply(res.data);
  }
  /** « Non merci » : rien n'est écrit avant la fin du message. */
  async function refuse(slug: string): Promise<void> {
    stay(slug);
    const before = leaving.value;
    const l: Leaving = {
      slug,
      base: store.version(propositionPath(slug)) ?? "",
      timer: setTimeout(() => void close(l), TOAST_MS),
    };
    leaving.value = l;
    seances.notifyUndo("Idée refusée.", ideaKey(slug), () => stay(slug));
    if (before?.timer) {
      clearTimeout(before.timer);
      await close(before);
    }
  }

  return { open, leaving, busy, error, kindOf, isDirty, keep, take, refuse, stay };
});
