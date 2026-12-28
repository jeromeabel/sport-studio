<script setup lang="ts">
import ViewHeader from "@/components/ViewHeader.vue";
import { returnTo } from "../composables/useBack";
import ActivitySheet from "@/components/ActivitySheet.vue";
import { Button } from "@/components/ui/button";
import { computed, ref, watch, type Component } from "vue";
import { Plus } from "@lucide/vue";
import { useRoute, useRouter } from "vue-router";
import { cardSession, dayCard } from "../../domain/day-card";
import { activityEntry, type Effort } from "../../domain/gestures";
import { dayHeading } from "../../domain/home";
import { effectiveItems, dayOf, principalItem, programmeWeek, weekAt } from "../../domain/week";
import type { Activity } from "../../domain/schema";
import {
  activityFromLabel,
  flatChoices,
  lastDuration,
  otherChoices,
  type Choice,
} from "../../domain/other-choices";
import { activityIcon, activityIconOfLabel, iconOfSeance } from "../lib/seance-icons";
import { useFavorites } from "../composables/useFavorites";
import { useViewedDate } from "../composables/useViewedDate";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const router = useRouter();
const route = useRoute();
const extra = computed(() => route.query.ajout === "1");
const { favorites } = useFavorites();
/** Jour vu (`?date=`, défaut aujourd'hui) ; un jour à venir ne reçoit pas d'activité. */
const { date, mode, back } = useViewedDate();

const card = computed(() => {
  if (!store.bundle) return undefined;
  return dayCard({
    bundle: store.bundle,
    entries: store.journal,
    adjustments: store.adjustments,
    date: date.value,
    today: store.today,
    week: weekAt(store.bundle.programme, date.value),
    // Même lecture que l'accueil (`DayPanel`) : la carte ne voit que ce qu'elle lit.
    session: cardSession(store.session),
  });
});

/** Activité principale du jour vu (programme), faite ou non. */
const mainActivity = computed(() => {
  const b = store.bundle;
  if (!b?.programme) return undefined;
  const w = programmeWeek(b.programme, date.value);
  if (w.phase !== "during") return undefined;
  const main = principalItem({
    items: effectiveItems(w.plan.days[dayOf(date.value)], date.value, store.journal, b),
  });
  return main && !("seance" in main) ? main : undefined;
});

/** Élément prévu au jour vu, celui que la page remplace (séance, ou activité non faite). */
const planned = computed<
  | { kind: "seance"; slug: string; title: string; minutes?: number | undefined }
  | { kind: "activity"; activity: Activity; label: string }
  | undefined
>(() => {
  const c = card.value;
  if (!store.bundle || !c) return undefined;
  const main = mainActivity.value;
  if (main) {
    return c.state === "planned" || c.state === "dropped"
      ? { kind: "activity", activity: main.activity, label: main.label }
      : undefined;
  }
  // Retirée ou arrêtée : un autre choix reste possible, le choix prend sa place.
  const replaceable = c.state === "planned" || c.state === "dropped" || c.state === "stopped";
  if (!replaceable || c.subject.kind !== "seance") return undefined;
  // Déjà remplacée (imprévu `replaced`) : on remplace toujours la séance d'origine.
  if (c.state !== "planned" || !c.replaces) {
    const { slug, title, minutes } = c.subject;
    return { kind: "seance", slug, title, minutes: minutes ?? lastSeanceMinutes(slug) };
  }
  const { slug, title } = c.replaces;
  const minutes =
    store.bundle.seances.find((s) => s.slug === slug)?.minutes ?? lastSeanceMinutes(slug);
  return { kind: "seance", slug, title, minutes };
});
const replacesKey = computed(() => {
  const p = planned.value;
  return p === undefined ? undefined : p.kind === "seance" ? p.slug : p.activity;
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

/** Élément remplacé par le choix ; `?ajout=1` (« Ajouter ») : rien, le choix vient en plus. */
const replaces = computed(() => (extra.value ? undefined : replacesKey.value));

/** Jour à venir sans élément à remplacer : rien à proposer. */
const nothing = computed(() => mode.value === "future" && replaces.value === undefined);

/** Une seule liste ; un jour à venir, seulement des séances. */
const choices = computed<Choice[]>(() => {
  const b = store.bundle;
  if (!b || nothing.value) return [];
  const p = planned.value;
  return flatChoices(
    otherChoices({
      bundle: b,
      entries: store.journal,
      favorites: favorites.value,
      onlyFavorites: false,
      ...(p?.kind === "seance" && { planned: p.slug }),
    }),
  ).filter(
    (c) =>
      c.kind === "seance" ||
      (mode.value !== "future" && !(p?.kind === "activity" && c.activity === p.activity)),
  );
});

const context = computed(() => {
  const p = planned.value;
  const day = dayHeading(date.value, store.today);
  if (extra.value) return `${day}, en plus`;
  if (!p) return null;
  if (p.kind === "activity") return `${day}, remplace ${p.label}`;
  return `${day}, remplace ${p.title}${p.minutes !== undefined ? ` (${p.minutes} min)` : ""}`;
});

const titleOf = (c: Choice): string => (c.kind === "seance" ? c.title : c.label);
/** Mêmes icônes qu'à l'accueil : séance selon type et rythme, activité selon son libellé. */
const iconOf = (c: Choice): Component => {
  if (c.kind !== "seance")
    return c.activity ? activityIcon(c.activity) : activityIconOfLabel(c.label);
  const s = store.bundle?.seances.find((x) => x.slug === c.slug);
  return iconOfSeance({ type: c.type, daily: s?.daily });
};
const subOf = (c: Choice): string | undefined => {
  const m = c.kind === "seance" ? c.minutes : c.lastMinutes;
  return m !== undefined ? `${m} min` : undefined;
};

type Sheet = {
  replaces?: string;
  label: string;
  activity?: Activity;
  icon: Component;
  minutes?: number;
};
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
        ...(replaces.value !== undefined
          ? { replaces: replaces.value }
          : mode.value === "past" && { autre: "1" }),
      },
    });
    return;
  }
  sheet.value = {
    ...(replaces.value !== undefined && { replaces: replaces.value }),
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
    ...(replaces.value !== undefined && { replaces: replaces.value }),
    label,
    icon: activityIcon(activity),
    ...(activity !== undefined && { activity }),
    minutes: lastDuration(store.journal, label),
  };
}

async function save({ distanceKm, ...v }: Effort & { note?: string }): Promise<void> {
  const s = sheet.value;
  if (!s) return;
  await store.addEntry(
    activityEntry({
      date: date.value,
      label: s.label,
      ...(s.activity !== undefined && { activity: s.activity }),
      ...v,
      ...(typeof distanceKm === "number" && { distanceKm }),
      ...(s.replaces !== undefined && { replaces: s.replaces }),
      now: new Date().toISOString(),
    }),
  );
  await returnTo(router, back.value);
}
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader :title="extra ? 'Ajouter' : 'Autre séance'" :sub="context || undefined" />

    <p v-if="nothing" data-testid="nothing" class="text-muted-foreground">
      Rien à remplacer ce jour-là.
    </p>

    <template v-else>
      <ul v-if="choices.length > 0" data-testid="choices" class="flex flex-col gap-2">
        <li v-for="c in choices" :key="c.kind === 'seance' ? `s:${c.slug}` : `a:${c.label}`">
          <button
            type="button"
            data-testid="choice"
            class="hover-tint flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl bg-surface px-4 py-2 text-left"
            @click="pick(c)"
          >
            <component :is="iconOf(c)" class="size-6 shrink-0" aria-hidden="true" />
            <span class="min-w-0 flex-1 text-base font-semibold">{{ titleOf(c) }}</span>
            <span v-if="subOf(c)" class="shrink-0 text-sm text-muted-foreground">{{
              subOf(c)
            }}</span>
          </button>
        </li>
      </ul>

      <p v-else data-testid="no-choice" class="text-muted-foreground">Rien à proposer.</p>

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
      :distance="
        sheet.activity === 'footing'
          ? { ...(store.bundle?.parcours && { list: store.bundle.parcours }), fresh: true }
          : undefined
      "
      @save="save"
    />
  </section>
</template>
