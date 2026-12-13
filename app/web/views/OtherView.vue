<script setup lang="ts">
import ViewHeader from "@/components/ViewHeader.vue";
import { returnTo } from "../composables/useBack";
import ActivitySheet from "@/components/ActivitySheet.vue";
import { Button } from "@/components/ui/button";
import { computed, ref, watch, type Component } from "vue";
import { ChevronRight, Plus, Star } from "@lucide/vue";
import { useRouter } from "vue-router";
import { cardSession, dayCard } from "../../domain/day-card";
import { activityEntry } from "../../domain/gestures";
import { dayHeading } from "../../domain/home";
import { effectiveItems, dayOf, principalItem, programmeWeek, weekAt } from "../../domain/week";
import type { Activity } from "../../domain/schema";
import {
  activityFromLabel,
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
const { favorites } = useFavorites();
const onlyFavorites = ref(false);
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

/** Élément prévu au jour vu, celui que « autre chose » remplace (séance, ou activité non faite). */
const planned = computed<
  | { kind: "seance"; slug: string; title: string; minutes?: number | undefined }
  | { kind: "activity"; activity: Activity; label: string }
  | undefined
>(() => {
  const c = card.value;
  if (!store.bundle || !c) return undefined;
  const main = mainActivity.value;
  if (main) {
    return c.state === "planned"
      ? { kind: "activity", activity: main.activity, label: main.label }
      : undefined;
  }
  // Retirée ou arrêtée : « Changer de séance » reste possible, le choix prend sa place.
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
/** Jour d'activité principale (faite ou non) : deux sections, « Ajouter » et « Remplacer … ». */
const activityDay = computed(() => mainActivity.value !== undefined);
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

type Lists = { shorter: Choice[]; recent: Choice[]; all: Choice[] };
const noLists: Lists = { shorter: [], recent: [], all: [] };

function listsFor(seancesOnly: boolean, withoutActivity?: Activity): Lists {
  if (!store.bundle) return noLists;
  const all = otherChoices({
    bundle: store.bundle,
    entries: store.journal,
    favorites: favorites.value,
    ...(planned.value?.kind === "seance" && { planned: planned.value.slug }),
    onlyFavorites: onlyFavorites.value,
  });
  const keep = (list: Choice[]) =>
    list.filter(
      (c) =>
        (!seancesOnly || c.kind === "seance") &&
        (withoutActivity === undefined || c.kind === "seance" || c.activity !== withoutActivity),
    );
  return { shorter: keep(all.shorter), recent: keep(all.recent), all: keep(all.all) };
}

type Group = { id: string; title: string | null; replaces: string | undefined; lists: Lists };
/** Sections du jour vu : une seule sans titre un jour de séance, deux un jour d'activité. */
const groups = computed<Group[]>(() => {
  if (!activityDay.value) {
    // Jour à venir : seulement des séances, et seulement à la place d'une séance prévue.
    const future = mode.value === "future";
    return [
      {
        id: "main",
        title: null,
        replaces: replacesKey.value,
        lists: future && !planned.value ? noLists : listsFor(future),
      },
    ];
  }
  const out: Group[] = [];
  if (mode.value !== "future")
    out.push({ id: "add", title: "Ajouter", replaces: undefined, lists: listsFor(false) });
  const p = planned.value;
  if (p?.kind === "activity")
    out.push({
      id: "replace",
      title: `Remplacer ${p.label}`,
      replaces: p.activity,
      lists: listsFor(mode.value === "future", p.activity),
    });
  return out;
});

/** Aucune liste à montrer (filtre « Favoris » sans favori, par exemple). */
const empty = computed(() =>
  groups.value.every(
    (g) => g.lists.shorter.length + g.lists.recent.length + g.lists.all.length === 0,
  ),
);

/** Jour à venir sans élément principal : rien à remplacer, rien à proposer. */
const nothing = computed(() => mode.value === "future" && !planned.value && !activityDay.value);

const context = computed(() => {
  const p = planned.value;
  return p?.kind === "seance"
    ? `${dayHeading(date.value, store.today)}, remplace ${p.title}${
        p.minutes !== undefined ? ` (${p.minutes} min)` : ""
      }`
    : null;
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

function pick(c: Choice, replaces: string | undefined): void {
  if (c.kind === "seance") {
    void router.push({
      name: "seance",
      params: { slug: c.slug },
      query: {
        ...(mode.value !== "today" && { date: date.value }),
        ...(replaces !== undefined ? { replaces } : mode.value === "past" && { autre: "1" }),
      },
    });
    return;
  }
  sheet.value = {
    ...(replaces !== undefined && { replaces }),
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
    // La saisie libre s'ajoute ; un jour de séance, elle remplace la séance prévue.
    ...(!activityDay.value && replacesKey.value !== undefined && { replaces: replacesKey.value }),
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
      ...(s.replaces !== undefined && { replaces: s.replaces }),
      now: new Date().toISOString(),
    }),
  );
  await returnTo(router, back.value);
}
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader title="Faire autre chose" :sub="context || undefined" />

    <p v-if="nothing" data-testid="nothing" class="text-muted-foreground">
      Rien à remplacer ce jour-là.
    </p>

    <template v-else>
      <Button
        type="button"
        variant="outline"
        size="xl"
        data-testid="chip-favoris"
        :aria-pressed="onlyFavorites"
        class="self-start aria-pressed:bg-foreground aria-pressed:text-background aria-pressed:hover:bg-foreground aria-pressed:hover:text-background"
        @click="onlyFavorites = !onlyFavorites"
      >
        <Star aria-hidden="true" />
        Favoris
      </Button>

      <component
        :is="group.title === null ? 'div' : 'section'"
        v-for="group in groups"
        :key="group.id"
        :class="group.title === null ? 'contents' : 'flex flex-col gap-3'"
      >
        <h2 v-if="group.title !== null" class="text-lg font-semibold">{{ group.title }}</h2>
        <template
          v-for="section in [
            { id: 'shorter', title: 'Plus court', list: group.lists.shorter },
            { id: 'recent', title: 'Récents et favoris', list: group.lists.recent },
            { id: 'all', title: 'Tout', list: group.lists.all },
          ]"
          :key="section.id"
        >
          <section
            v-if="section.list.length > 0"
            :data-testid="
              group.title === null ? `section-${section.id}` : `section-${group.id}-${section.id}`
            "
            class="flex flex-col gap-2"
          >
            <component :is="group.title === null ? 'h2' : 'h3'" class="section-label">{{
              section.title
            }}</component>
            <ul class="flex flex-col gap-2">
              <li
                v-for="c in section.list"
                :key="c.kind === 'seance' ? `s:${c.slug}` : `a:${c.label}`"
              >
                <button
                  type="button"
                  data-testid="choice"
                  class="hover-tint cursor-pointer flex min-h-12 w-full items-center gap-3 rounded-2xl bg-surface p-3 text-left"
                  @click="pick(c, group.replaces)"
                >
                  <component :is="iconOf(c)" class="size-6 shrink-0" aria-hidden="true" />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-lg font-semibold">{{ titleOf(c) }}</span>
                    <span v-if="subOf(c)" class="block text-sm text-muted-foreground">{{
                      subOf(c)
                    }}</span>
                  </span>
                  <ChevronRight
                    v-if="c.kind === 'seance'"
                    class="size-5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </button>
              </li>
            </ul>
          </section>
        </template>
      </component>

      <p v-if="empty" data-testid="no-choice" class="text-muted-foreground">
        {{ onlyFavorites ? "Aucun favori pour l'instant." : "Rien à proposer." }}
      </p>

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
