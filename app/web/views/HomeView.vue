<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Backpack } from "@lucide/vue";
import {
  dateOfMs,
  dayHeading,
  ddmm,
  isSessionActive,
  isSessionUnsaved,
  sessionProgress,
  startedLabel,
} from "../../domain/home";
import { ACTIVITY_EQUIPMENT, formatKit } from "../../domain/kit";
import { buildPlan, planEquipment, planPlace } from "../../domain/player";
import type { Activity, Day, DayItem } from "../../domain/schema";
import {
  dayOf,
  dayStatus,
  isItemDone,
  principalItem,
  programmeWeek,
  weekDates,
} from "../../domain/week";
import { Button } from "@/components/ui/button";
import ReplaceSessionDialog from "@/components/ReplaceSessionDialog.vue";
import WeekStrip, { type StripDay } from "@/components/WeekStrip.vue";
import { useStartSession } from "../composables/useStartSession";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const appVersion = __APP_VERSION__;
const router = useRouter();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);
const programme = computed(() => bundle.value?.programme ?? null);
const prog = computed(() => (programme.value ? programmeWeek(programme.value, today.value) : null));
const selected = ref(store.today);
const confirming = ref(false);
// Jour changé, appli restée ouverte : la sélection sur l'ancien « aujourd'hui » suit le nouveau.
watch(today, (now, before) => {
  if (selected.value === before) selected.value = now;
});

const titleOf = (slug: string) => bundle.value?.seances.find((s) => s.slug === slug)?.title ?? slug;

/** Semaine bornée par `programmeWeek` : jamais la semaine brute. */
const stripDays = computed<StripDay[]>(() =>
  weekDates(today.value).map((date) => {
    const key = dayOf(date);
    return {
      key,
      date,
      letter: key.slice(0, 1),
      num: Number(date.slice(8, 10)),
      isToday: date === today.value,
      status: dayStatus({
        date,
        today: today.value,
        start: programme.value?.start ?? null,
        plan: prog.value?.plan.days[key],
        entries: store.journal,
        bundle: bundle.value,
      }),
    };
  }),
);

const banner = computed(() => {
  if (!programme.value || !prog.value) return null;
  const { week, of, phase } = prog.value;
  const tail =
    phase === "before"
      ? ` · commence le ${ddmm(programme.value.start)}`
      : phase === "after"
        ? " · programme terminé"
        : "";
  return `${programme.value.name} · semaine ${week}/${of}${tail}`;
});

const session = computed(() => {
  const row = store.session;
  if (!row || !isSessionActive(row)) return null;
  return {
    slug: row.seance,
    title: titleOf(row.seance),
    progress: sessionProgress(row.state.stepIndex, row.plan.length),
    started: startedLabel(dateOfMs(row.state.startedAt), today.value),
  };
});

/** Séance finie, pas encore au journal : prend la place de l'action principale du jour. */
const unsaved = computed(() => {
  const row = store.session;
  return row && isSessionUnsaved(row) ? { slug: row.seance, title: titleOf(row.seance) } : null;
});

const dayKey = computed<Day>(() => dayOf(selected.value));
const dayPlan = computed(() => prog.value?.plan.days[dayKey.value]);
const isToday = computed(() => selected.value === today.value);

type ItemView = {
  key: string;
  label: string;
  seance?: string;
  activity?: Activity;
  steps?: number;
  kit: string;
  done: boolean;
  entryId?: string;
  principal: boolean;
};

const items = computed<ItemView[]>(() => {
  const plan = dayPlan.value;
  const b = bundle.value;
  if (!plan || !b) return [];
  const main = principalItem(plan);
  return plan.items.map((item: DayItem, i) => {
    const done = isItemDone(item, selected.value, store.journal);
    const principal = item === main;
    if ("seance" in item) {
      const steps = buildPlan({
        bundle: b,
        seance: item.seance,
        day: dayKey.value,
        week: prog.value?.week ?? null,
        adjustments: store.adjustments,
      });
      return {
        key: `${i}-${item.seance}`,
        label: titleOf(item.seance),
        seance: item.seance,
        steps: steps.length,
        kit: formatKit(planEquipment(steps), planPlace(steps)),
        done,
        principal,
      };
    }
    const entry = store.journal.find(
      (e) => e.kind === "activity" && e.date === selected.value && e.activity === item.activity,
    );
    return {
      key: `${i}-${item.activity}`,
      label: item.label,
      activity: item.activity,
      kit: formatKit(ACTIVITY_EQUIPMENT[item.activity]),
      done,
      ...(entry ? { entryId: entry.id } : {}),
      principal,
    };
  });
});

const quick = computed(() => bundle.value?.seances.filter((s) => s.quick) ?? []);
const recent = computed(() => store.journal.slice(-3).reverse());
const recentTitle = (e: (typeof store.journal)[number]) =>
  e.kind === "activity" ? e.label : titleOf(e.seance);

const goSeance = (slug: string) =>
  router.push({ name: "seance", params: { slug }, query: { day: dayKey.value } });

/** Commencer : crée la séance en cours puis ouvre le lecteur (confirmation si une autre tourne). */
const starter = useStartSession();
const start = (slug: string) => starter.request(slug, dayKey.value);

const busy = ref(false);

async function toggleActivity(item: ItemView): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    if (item.entryId) {
      await store.removeEntry(item.entryId);
    } else if (item.activity) {
      await store.addEntry({
        kind: "activity",
        id: crypto.randomUUID(),
        date: selected.value,
        activity: item.activity,
        label: item.label,
      });
    }
  } finally {
    busy.value = false;
  }
}

async function discard(): Promise<void> {
  await store.discard();
  confirming.value = false;
}

/** Une seule action principale : Reprendre, sinon l'élément principal du jour sélectionné. */
const isSlot = (item: ItemView) =>
  isToday.value && item.principal && session.value === null && unsaved.value === null;
const isPrimary = (item: ItemView) => isSlot(item) && !item.done;
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <h1 class="sr-only">Accueil</h1>

    <div v-if="!bundle" class="flex flex-col gap-3">
      <p class="text-xl font-semibold">Aucune séance pour l'instant.</p>
      <p class="text-muted-foreground">
        Les séances viennent de l'ordinateur, dans un fichier <code>bundle.zip</code>.
      </p>
      <Button size="primary-action" @click="router.push({ name: 'data' })"
        >Importer un bundle</Button
      >
    </div>

    <template v-else>
      <div
        v-if="session"
        data-testid="session"
        class="flex flex-col gap-3 rounded-lg border-2 border-foreground p-4"
      >
        <div>
          <p class="text-xl font-semibold">{{ session.title }}</p>
          <p class="text-muted-foreground">
            {{ session.progress
            }}<template v-if="session.started"> · {{ session.started }}</template>
          </p>
        </div>
        <Button
          size="primary-action"
          @click="router.push({ name: 'player', params: { slug: session.slug } })"
        >
          Reprendre
        </Button>
        <div
          v-if="confirming"
          role="alertdialog"
          aria-label="Abandonner la séance"
          class="flex flex-col gap-2"
        >
          <p>Abandonner cette séance ? Rien ne sera enregistré.</p>
          <div class="flex gap-2">
            <Button
              variant="outline"
              size="xl"
              class="flex-1"
              data-testid="confirm-discard"
              @click="discard"
            >
              Abandonner
            </Button>
            <Button variant="secondary" size="xl" class="flex-1" @click="confirming = false"
              >Garder</Button
            >
          </div>
        </div>
        <Button v-else variant="outline" size="xl" @click="confirming = true">Abandonner</Button>
      </div>

      <div
        v-if="unsaved"
        data-testid="unsaved"
        class="flex flex-col gap-3 rounded-lg border-2 border-foreground p-4"
      >
        <div>
          <p class="text-xl font-semibold">Séance à enregistrer</p>
          <p class="text-muted-foreground">{{ unsaved.title }}</p>
        </div>
        <Button
          size="primary-action"
          @click="router.push({ name: 'player', params: { slug: unsaved.slug } })"
        >
          Enregistrer
        </Button>
      </div>

      <p v-if="banner" class="text-sm text-muted-foreground">{{ banner }}</p>

      <template v-if="programme">
        <WeekStrip :days="stripDays" :selected="selected" @select="selected = $event" />

        <div class="flex flex-col gap-3" data-testid="day">
          <h2 class="text-xl font-semibold">{{ dayHeading(selected, today) }}</h2>
          <p v-if="dayPlan?.note" class="text-sm text-muted-foreground">{{ dayPlan.note }}</p>
          <p v-if="items.length === 0">Repos.</p>

          <article v-for="item in items" :key="item.key" class="flex flex-col gap-2">
            <p class="text-lg font-medium">{{ item.label }}</p>
            <p v-if="item.seance && item.steps === 0" class="text-muted-foreground">
              Aucune étape aujourd'hui.
            </p>
            <p v-else-if="item.seance" class="text-muted-foreground">
              {{ item.steps }} {{ item.steps === 1 ? "étape" : "étapes" }}
            </p>
            <p
              v-if="item.kit"
              data-testid="kit"
              class="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Backpack class="size-4 shrink-0" role="img" aria-label="À prévoir" />
              <span>À prévoir : {{ item.kit }}</span>
            </p>

            <template v-if="item.seance">
              <template v-if="isToday && item.steps">
                <Button
                  v-if="item.done"
                  :size="isSlot(item) ? 'primary-action' : 'xl'"
                  variant="secondary"
                  disabled
                >
                  Faite ✓
                </Button>
                <Button
                  v-else
                  :size="isPrimary(item) ? 'primary-action' : 'xl'"
                  :variant="isPrimary(item) ? 'default' : 'outline'"
                  @click="start(item.seance)"
                >
                  Commencer
                </Button>
                <Button v-if="item.done" variant="outline" size="xl" @click="start(item.seance)">
                  Refaire
                </Button>
              </template>
              <Button variant="outline" size="xl" @click="goSeance(item.seance)"
                >Voir la séance</Button
              >
            </template>

            <Button
              v-else-if="isToday"
              :size="isSlot(item) ? 'primary-action' : 'xl'"
              :variant="item.done ? 'secondary' : isPrimary(item) ? 'default' : 'outline'"
              :aria-pressed="item.done"
              :disabled="busy"
              @click="toggleActivity(item)"
            >
              {{ item.done ? "Fait ✓" : "Fait" }}
            </Button>
          </article>
        </div>
      </template>

      <section v-if="quick.length" data-testid="quick" class="flex flex-col gap-2">
        <h2 class="text-base font-semibold">Accès rapide</h2>
        <Button
          v-for="s in quick"
          :key="s.slug"
          variant="outline"
          size="xl"
          @click="router.push({ name: 'seance', params: { slug: s.slug } })"
        >
          {{ s.title }}
        </Button>
      </section>

      <details data-testid="all-seances" :open="!programme" class="flex flex-col gap-2">
        <summary class="flex min-h-12 cursor-pointer items-center text-base font-semibold">
          Toutes les séances
        </summary>
        <ul class="flex flex-col">
          <li v-for="s in bundle.seances" :key="s.slug">
            <RouterLink
              :to="{ name: 'seance', params: { slug: s.slug } }"
              class="flex min-h-12 items-center underline underline-offset-4"
            >
              {{ s.title }}
            </RouterLink>
          </li>
        </ul>
      </details>

      <section data-testid="recent" class="flex flex-col gap-2">
        <h2 class="text-base font-semibold">Derniers jours</h2>
        <ul v-if="recent.length" class="flex flex-col gap-1">
          <li v-for="e in recent" :key="e.id" class="flex justify-between gap-2">
            <span>{{ ddmm(e.date) }} · {{ recentTitle(e) }}</span>
            <span v-if="e.kind === 'seance'" class="text-muted-foreground"
              >douleur {{ e.pain }}/10</span
            >
          </li>
        </ul>
        <p v-else class="text-muted-foreground">Rien d'enregistré pour l'instant.</p>
        <RouterLink
          :to="{ name: 'journal' }"
          class="flex min-h-12 items-center underline underline-offset-4"
        >
          Tout le journal
        </RouterLink>
      </section>
    </template>

    <ReplaceSessionDialog
      :title="starter.pending.value?.title ?? null"
      :unsaved="starter.pending.value?.unsaved ?? false"
      @confirm="starter.confirm"
      @cancel="starter.cancel"
    />
    <p class="mt-6 text-center text-xs text-muted-foreground">Version {{ appVersion }}</p>
  </section>
</template>
