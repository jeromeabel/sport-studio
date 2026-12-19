import { ref, toRaw } from "vue";
import { useRouter } from "vue-router";
import { departPlan } from "../../domain/depart";
import { buildPlan, unrollRounds } from "../../domain/player";
import { stoppedEntry } from "../../domain/settle";
import type { Day } from "../../domain/schema";
import { appDeps, useAppStore } from "../stores/app";
import { useSessionPlayer } from "./useSessionPlayer";

/**
 * `replaces` : séance prévue que la séance lancée remplace (imprévu) ; `depart` : partie 2 du
 * bilan de départ (`slug` = séance `depart`, plan = échauffement + tests manquants).
 */
type StartOpts = { replaces?: string; depart?: true };

/**
 * « Commencer » depuis l'accueil ou l'aperçu : même séance en cours → on la reprend ; autre
 * séance en cours → `pending` porte son titre et attend `confirm()` (arrêt écrit au journal,
 * puis départ).
 */
export function useStartSession() {
  const store = useAppStore();
  const router = useRouter();
  const player = useSessionPlayer(appDeps.db);
  const pending = ref<{
    title: string;
    slug: string;
    day: Day;
    opts: StartOpts;
  } | null>(null);

  const titleOf = (slug: string) =>
    store.bundle?.seances.find((s) => s.slug === slug)?.title ?? slug;

  async function launch(slug: string, day: Day, opts: StartOpts): Promise<void> {
    const bundle = store.bundle;
    if (!bundle) return;
    const week = store.currentWeek;
    const plan = opts.depart
      ? departPlan({ bundle, entries: store.journal, day })
      : unrollRounds(
          buildPlan({
            bundle,
            seance: slug,
            day,
            week,
            adjustments: store.adjustments,
            today: store.today,
          }),
        );
    if (plan.length === 0) return;
    await player.start({
      seance: slug,
      plan,
      date: store.today,
      week,
      ...(week !== null && bundle.programme ? { programme: bundle.programme.slug } : {}),
      ...(opts.replaces !== undefined ? { replaces: opts.replaces } : {}),
      ...(opts.depart ? { depart: true as const } : {}),
    });
    await router.push({ name: "player", params: { slug } });
  }

  async function request(slug: string, day: Day, opts: StartOpts = {}): Promise<void> {
    const current = store.session;
    if (current?.seance === slug) {
      await router.push({ name: "player", params: { slug } });
    } else if (current) {
      // Autre séance en cours : arrêtée seulement avec accord, ce qui est fait est gardé.
      pending.value = { title: titleOf(current.seance), slug, day, opts };
    } else {
      await launch(slug, day, opts);
    }
  }

  async function confirm(): Promise<void> {
    const p = pending.value;
    pending.value = null;
    if (!p) return;
    const current = store.session ? toRaw(store.session) : null;
    const entry = current ? stoppedEntry(current, Date.now()) : null;
    if (entry) await store.saveSessionEntry(entry);
    await player.discard();
    await launch(p.slug, p.day, p.opts);
  }

  return { pending, request, confirm, cancel: () => (pending.value = null) };
}
