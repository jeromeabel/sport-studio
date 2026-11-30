<script setup lang="ts">
import BackHome from "@/components/BackHome.vue";
import ActivitySheet from "@/components/ActivitySheet.vue";
import { Button } from "@/components/ui/button";
import { computed, ref, watch, type Component } from "vue";
import { Plus, Star } from "@lucide/vue";
import { useRouter } from "vue-router";
import { cardSession, dayCard } from "../../domain/day-card";
import { activityEntry } from "../../domain/gestures";
import { dayHeading } from "../../domain/home";
import { weekAt } from "../../domain/week";
import type { Activity } from "../../domain/schema";
import {
  activityFromLabel,
  lastDuration,
  otherChoices,
  type Choice,
} from "../../domain/other-choices";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useFavorites } from "../composables/useFavorites";
import { useViewedDate } from "../composables/useViewedDate";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();
const { favorites } = useFavorites();
const onlyFavorites = ref(false);
/** Jour vu (`?date=`, défaut aujourd'hui) ; un jour à venir ne reçoit pas d'activité. */
const { date, mode, back } = useViewedDate();

/** Séance prévue au jour vu, celle que « autre chose » remplace. */
const planned = computed(() => {
  if (!store.bundle) return undefined;
  const card = dayCard({
    bundle: store.bundle,
    entries: store.journal,
    adjustments: store.adjustments,
    date: date.value,
    today: store.today,
    week: weekAt(store.bundle.programme, date.value),
    // Même lecture que l'accueil (`DayPanel`) : la carte ne voit que ce qu'elle lit.
    session: cardSession(store.session),
  });
  if (card.state !== "planned" || card.subject.kind !== "seance") return undefined;
  // Déjà remplacée (imprévu `replaced`) : on remplace toujours la séance d'origine.
  if (!card.replaces) {
    const { slug, title, minutes } = card.subject;
    return { slug, title, minutes: minutes ?? lastSeanceMinutes(slug) };
  }
  const { slug, title } = card.replaces;
  const minutes =
    store.bundle.seances.find((s) => s.slug === slug)?.minutes ?? lastSeanceMinutes(slug);
  return { slug, title, minutes };
});

/** Durée sans `minutes` au bundle : celle de la dernière fois au lecteur (pas une déclaration). */
function lastSeanceMinutes(slug: string): number | undefined {
  const last = store.journal
    .filter(
      (e) =>
        e.kind === "seance" && e.seance === slug && e.status !== "declared" && e.durationSec > 0,
    )
    .reduce<(typeof store.journal)[number] | undefined>(
      (a, e) => (!a || e.date >= a.date ? e : a),
      undefined,
    );
  return last?.kind === "seance" ? Math.max(1, Math.round(last.durationSec / 60)) : undefined;
}

const choices = computed(() => {
  if (!store.bundle) return { shorter: [], recent: [], all: [] };
  const all = otherChoices({
    bundle: store.bundle,
    entries: store.journal,
    favorites: favorites.value,
    planned: planned.value?.slug,
    onlyFavorites: onlyFavorites.value,
  });
  if (mode.value !== "future") return all;
  // Jour à venir : seulement des séances, et seulement à la place d'une séance prévue.
  const seances = (list: Choice[]) =>
    planned.value ? list.filter((c) => c.kind === "seance") : [];
  return { shorter: seances(all.shorter), recent: seances(all.recent), all: seances(all.all) };
});

/** Jour à venir sans séance prévue : rien à remplacer, rien à proposer. */
const nothing = computed(() => mode.value === "future" && !planned.value);

const context = computed(() =>
  planned.value
    ? `${dayHeading(date.value, store.today)}, à la place de ${planned.value.title}${
        planned.value.minutes !== undefined ? ` (${planned.value.minutes} min)` : ""
      }`
    : null,
);

const titleOf = (c: Choice): string => (c.kind === "seance" ? c.title : c.label);
const iconOf = (c: Choice): Component =>
  c.kind === "seance" ? seanceIcon(c.type) : activityIcon(c.activity);
const subOf = (c: Choice): string | undefined => {
  const m = c.kind === "seance" ? c.minutes : c.lastMinutes;
  return m !== undefined ? `${m} min` : undefined;
};

type Sheet = { label: string; activity?: Activity; icon: Component; minutes?: number };
const sheet = ref<Sheet | null>(null);
const sheetOpen = computed({
  get: () => sheet.value !== null,
  set: (o) => {
    if (!o) sheet.value = null;
  },
});
const freeLabel = ref("");
const adding = ref(false);

function pick(c: Choice): void {
  if (c.kind === "seance") {
    void router.push({
      name: "seance",
      params: { slug: c.slug },
      query: {
        ...(mode.value !== "today" && { date: date.value }),
        ...(planned.value
          ? { replaces: planned.value.slug }
          : mode.value === "past" && { autre: "1" }),
      },
    });
    return;
  }
  sheet.value = {
    label: c.label,
    icon: iconOf(c),
    ...(c.activity !== undefined && { activity: c.activity }),
    minutes: c.lastMinutes,
  };
}

/** Libellé vide : un mot, pas de feuille ; il part dès qu'on retape. */
const freeError = ref(false);
watch(freeLabel, () => {
  freeError.value = false;
});

function startFree(): void {
  const label = freeLabel.value.trim();
  if (!label) {
    freeError.value = true;
    return;
  }
  const activity = activityFromLabel(label);
  sheet.value = {
    label,
    icon: activityIcon(activity),
    ...(activity !== undefined && { activity }),
    minutes: lastDuration(store.journal, label),
  };
}

async function save(v: { durationMin?: number; note?: string }): Promise<void> {
  const s = sheet.value;
  if (!s) return;
  await store.addEntry(
    activityEntry({
      date: date.value,
      label: s.label,
      ...(s.activity !== undefined && { activity: s.activity }),
      ...v,
      ...(planned.value && { replaces: planned.value.slug }),
      now: new Date().toISOString(),
    }),
  );
  await router.push(back.value);
}
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <BackHome :to="mode === 'today' ? undefined : back" />
    <div class="flex flex-col gap-1">
      <h1 class="text-xl font-semibold">Faire autre chose</h1>
      <p v-if="context" data-testid="context" class="text-muted-foreground">{{ context }}</p>
    </div>

    <p v-if="nothing" data-testid="nothing" class="text-muted-foreground">
      Rien à remplacer ce jour-là.
    </p>

    <template v-else>
      <button
        type="button"
        data-testid="chip-favoris"
        :aria-pressed="onlyFavorites"
        class="flex min-h-12 items-center gap-2 self-start rounded-full border border-border px-4 text-base aria-pressed:bg-foreground aria-pressed:text-background"
        @click="onlyFavorites = !onlyFavorites"
      >
        <Star class="size-5" aria-hidden="true" />
        Favoris
      </button>

      <template
        v-for="section in [
          { id: 'shorter', title: 'Plus court', list: choices.shorter },
          { id: 'recent', title: 'Récents et favoris', list: choices.recent },
          { id: 'all', title: 'Tout', list: choices.all },
        ]"
        :key="section.id"
      >
        <section
          v-if="section.id !== 'shorter' || section.list.length > 0"
          :data-testid="`section-${section.id}`"
          class="flex flex-col gap-2"
        >
          <h2 class="text-base font-semibold text-muted-foreground">{{ section.title }}</h2>
          <ul class="flex flex-col gap-2">
            <li
              v-for="c in section.list"
              :key="c.kind === 'seance' ? `s:${c.slug}` : `a:${c.label}`"
            >
              <button
                type="button"
                data-testid="choice"
                class="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface p-3 text-left"
                @click="pick(c)"
              >
                <component :is="iconOf(c)" class="size-6 shrink-0" aria-hidden="true" />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-lg font-semibold">{{ titleOf(c) }}</span>
                  <span v-if="subOf(c)" class="block text-sm text-muted-foreground">{{
                    subOf(c)
                  }}</span>
                </span>
              </button>
            </li>
          </ul>
        </section>
      </template>

      <div v-if="mode !== 'future'" class="flex flex-col gap-2">
        <Button v-if="!adding" type="button" variant="outline" size="xl" @click="adding = true">
          <Plus class="size-5" aria-hidden="true" />
          Ajouter une activité
        </Button>
        <form v-else class="flex flex-col gap-2" @submit.prevent="startFree">
          <label class="flex flex-col gap-1">
            <span class="text-base">Nom de l'activité</span>
            <input
              v-model="freeLabel"
              type="text"
              :aria-invalid="freeError || undefined"
              :aria-describedby="freeError ? 'free-error' : undefined"
              class="min-h-12 rounded-lg border border-border bg-background px-3 text-base"
            />
          </label>
          <p
            v-if="freeError"
            id="free-error"
            data-testid="free-error"
            role="alert"
            class="text-base"
          >
            Donne un nom à l'activité.
          </p>
          <Button type="submit" variant="outline" size="xl">Continuer</Button>
        </form>
      </div>
    </template>

    <ActivitySheet
      v-if="sheet"
      v-model:open="sheetOpen"
      :label="sheet.label"
      :icon="sheet.icon"
      :minutes="sheet.minutes"
      @save="save"
    />
  </section>
</template>
