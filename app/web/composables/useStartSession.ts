import { ref } from "vue";
import { useRouter } from "vue-router";
import { isSessionUnsaved } from "../../domain/home";
import { buildPlan } from "../../domain/player";
import type { Day } from "../../domain/schema";
import { appDeps, useAppStore } from "../stores/app";
import { useSessionPlayer } from "./useSessionPlayer";

/** `replaces` : séance prévue que la séance lancée remplace (imprévu). */
type StartOpts = { replaces?: string };

/**
 * « Commencer » depuis l'accueil ou l'aperçu : même séance en cours → on la reprend ; autre
 * séance en cours, ou séance finie non enregistrée → `pending` porte son titre et attend
 * `confirm()` (abandon puis départ).
 */
export function useStartSession() {
  const store = useAppStore();
  const router = useRouter();
  const player = useSessionPlayer(appDeps.db);
  const pending = ref<{
    title: string;
    slug: string;
    day: Day;
    unsaved: boolean;
    opts: StartOpts;
  } | null>(null);

  const titleOf = (slug: string) =>
    store.bundle?.seances.find((s) => s.slug === slug)?.title ?? slug;

  async function launch(slug: string, day: Day, opts: StartOpts): Promise<void> {
    const bundle = store.bundle;
    if (!bundle) return;
    const week = store.currentWeek;
    const plan = buildPlan({
      bundle,
      seance: slug,
      day,
      week,
      adjustments: store.adjustments,
      today: store.today,
    });
    if (plan.length === 0) return;
    await player.start({
      seance: slug,
      plan,
      date: store.today,
      week,
      ...(week !== null && bundle.programme ? { programme: bundle.programme.slug } : {}),
      ...(opts.replaces !== undefined ? { replaces: opts.replaces } : {}),
    });
    await router.push({ name: "player", params: { slug } });
  }

  async function request(slug: string, day: Day, opts: StartOpts = {}): Promise<void> {
    const current = store.session;
    if (current?.seance === slug && !isSessionUnsaved(current)) {
      await router.push({ name: "player", params: { slug } });
    } else if (current) {
      // Autre séance en cours, ou séance finie pas encore enregistrée : jamais perdue sans accord.
      pending.value = {
        title: titleOf(current.seance),
        slug,
        day,
        unsaved: isSessionUnsaved(current),
        opts,
      };
    } else {
      await launch(slug, day, opts);
    }
  }

  async function confirm(): Promise<void> {
    const p = pending.value;
    pending.value = null;
    if (!p) return;
    await player.discard();
    await launch(p.slug, p.day, p.opts);
  }

  return { pending, request, confirm, cancel: () => (pending.value = null) };
}
