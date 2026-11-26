import { ref } from "vue";
import { useRouter } from "vue-router";
import { isSessionActive } from "../../domain/home";
import { buildPlan } from "../../domain/player";
import type { Day } from "../../domain/schema";
import { appDeps, useAppStore } from "../stores/app";
import { useSessionPlayer } from "./useSessionPlayer";

/**
 * « Commencer » depuis l'accueil ou l'aperçu : même séance en cours → on la reprend ; autre
 * séance en cours → `pending` porte son titre et attend `confirm()` (abandon puis départ).
 */
export function useStartSession() {
  const store = useAppStore();
  const router = useRouter();
  const player = useSessionPlayer(appDeps.db);
  const pending = ref<{ title: string; slug: string; day: Day } | null>(null);

  const titleOf = (slug: string) =>
    store.bundle?.seances.find((s) => s.slug === slug)?.title ?? slug;

  async function launch(slug: string, day: Day): Promise<void> {
    const bundle = store.bundle;
    if (!bundle) return;
    const week = store.currentWeek;
    const plan = buildPlan({ bundle, seance: slug, day, week, adjustments: store.adjustments });
    if (plan.length === 0) return;
    await player.start({
      seance: slug,
      plan,
      date: store.today,
      week,
      ...(week !== null && bundle.programme ? { programme: bundle.programme.slug } : {}),
    });
    await router.push({ name: "player", params: { slug } });
  }

  async function request(slug: string, day: Day): Promise<void> {
    const current = store.session;
    if (current && !isSessionActive(current)) {
      // Séance finie : plus rien en cours, on la remplace sans demander.
      await player.discard();
      await launch(slug, day);
    } else if (current?.seance === slug) {
      await router.push({ name: "player", params: { slug } });
    } else if (current) {
      pending.value = { title: titleOf(current.seance), slug, day };
    } else {
      await launch(slug, day);
    }
  }

  async function confirm(): Promise<void> {
    const p = pending.value;
    pending.value = null;
    if (!p) return;
    await player.discard();
    await launch(p.slug, p.day);
  }

  return { pending, request, confirm, cancel: () => (pending.value = null) };
}
