<script setup lang="ts">
import { computed, ref, toRaw, watch, type Component } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { dayCard, type DayCard as Card } from "../../domain/day-card";
import {
  activityEntry,
  declaredSeanceEntry,
  dropEntry,
  moveEntry,
  moveSuggestion,
  pauseCount,
  pauseDots,
  withNote,
} from "../../domain/gestures";
import { isHeldDay } from "../../domain/held";
import {
  DAY_NAMES,
  dateOfMs,
  isSessionActive,
  isSessionUnsaved,
  startedLabel,
} from "../../domain/home";
import type { ActivityEntry, SeanceEntry } from "../../domain/journal";
import { MONTHS_FR } from "../../domain/print";
import type { Day } from "../../domain/schema";
import {
  dayOf,
  effectiveItems,
  isItemDone,
  principalItem,
  programmeWeek,
  weekDates,
} from "../../domain/week";
import { Button } from "@/components/ui/button";
import ActivitySheet from "@/components/ActivitySheet.vue";
import DayCard from "@/components/DayCard.vue";
import MiniCard from "@/components/MiniCard.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import ReplaceSessionDialog from "@/components/ReplaceSessionDialog.vue";
import WeekStrip, { type StripDay } from "@/components/WeekStrip.vue";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useStartSession } from "../composables/useStartSession";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const appBuild = __APP_BUILD__;
const router = useRouter();
const starter = useStartSession();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);
const programme = computed(() => bundle.value?.programme ?? null);
const selected = ref(store.today);
const isToday = computed(() => selected.value === today.value);
const dayKey = computed<Day>(() => dayOf(selected.value));
// Jour changé, appli restée ouverte : la sélection sur l'ancien « aujourd'hui » suit le nouveau.
watch(today, (now, before) => {
  if (selected.value === before) selected.value = now;
});

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const month = computed(() => capitalize(MONTHS_FR[Number(today.value.slice(5, 7)) - 1] ?? ""));
const dateLine = computed(
  () => `${DAY_NAMES[dayOf(today.value)].toLowerCase()} ${Number(today.value.slice(8, 10))}`,
);

const titleOf = (slug: string) => bundle.value?.seances.find((s) => s.slug === slug)?.title ?? slug;
const now = () => new Date().toISOString();
const weekOf = (date: string) =>
  programme.value ? programmeWeek(programme.value, date).week : null;

/** Séance en cours vue par la carte : « finie » couvre aussi la fin du plan atteinte. */
const cardSession = computed(() => {
  const row = store.session;
  if (!row) return null;
  return {
    seance: row.seance,
    date: row.date,
    plan: row.plan,
    state: { stepIndex: row.state.stepIndex, finished: isSessionUnsaved(row) },
  };
});

const cardOf = (date: string): Card => {
  const b = bundle.value;
  if (!b) return { state: "empty" };
  return dayCard({
    bundle: b,
    entries: store.journal,
    adjustments: store.adjustments,
    date,
    today: today.value,
    week: weekOf(date),
    session: cardSession.value,
  });
};
const card = computed(() => cardOf(selected.value));

const MARK: Record<Card["state"], StripDay["mark"]> = {
  empty: "none",
  planned: "planned",
  running: "planned",
  unsaved: "planned",
  stopped: "planned",
  done: "done",
  dropped: "dropped",
  moved: "dropped",
};
const iconOf = (c: Card): Component | null => {
  if (c.state === "empty") return null;
  const s = c.subject;
  return s.kind === "seance" ? seanceIcon(s.type) : activityIcon(s.activity);
};

const stripDays = computed<StripDay[]>(() =>
  weekDates(today.value).map((date) => {
    const key = dayOf(date);
    const c = cardOf(date);
    // Jour tenu sans élément principal (activité, séance hors programme) : même règle que les comptes.
    const held = isHeldDay(date, store.journal, bundle.value);
    return {
      key,
      date,
      letter: key.slice(0, 1),
      num: Number(date.slice(8, 10)),
      isToday: date === today.value,
      icon: iconOf(c),
      mark: held ? "done" : MARK[c.state],
    };
  }),
);

/** La carte montre-t-elle déjà la séance en cours (ou sa reprise) ? */
const cardHoldsSession = computed(
  () =>
    card.value.state === "running" ||
    card.value.state === "unsaved" ||
    (card.value.state === "stopped" && card.value.resumeAt !== undefined),
);

/** Séance en cours d'une autre séance (ou d'un autre jour) : bloc à part, Reprendre / Abandonner. */
const session = computed(() => {
  const row = store.session;
  if (!row || !isSessionActive(row) || cardHoldsSession.value) return null;
  return {
    slug: row.seance,
    title: titleOf(row.seance),
    progress: `Exercice ${Math.min(row.state.stepIndex + 1, row.plan.length)} sur ${row.plan.length}`,
    started: startedLabel(dateOfMs(row.state.startedAt), today.value),
  };
});
/** Séance finie, pas encore au journal, que la carte ne montre pas. */
const unsaved = computed(() => {
  const row = store.session;
  return row && isSessionUnsaved(row) && !cardHoldsSession.value
    ? { slug: row.seance, title: titleOf(row.seance) }
    : null;
});

/**
 * Gestes seulement aujourd'hui ; un bloc de séance en cours garde le seul bouton plein, la carte
 * prévue perd alors ses gestes (« Commencer » remplacerait la séance en cours).
 */
const interactive = computed(
  () =>
    isToday.value &&
    !((session.value !== null || unsaved.value !== null) && card.value.state === "planned"),
);

/** Élément principal du jour sélectionné (programme ou décalé) : la séance d'origine. */
const mainItem = computed(() => {
  const b = bundle.value;
  const p = programme.value;
  if (!b || !p) return undefined;
  const plan = programmeWeek(p, selected.value).plan.days[dayKey.value];
  return principalItem({ items: effectiveItems(plan, selected.value, store.journal, b) });
});
const mainSlug = computed(() =>
  mainItem.value && "seance" in mainItem.value ? mainItem.value.seance : undefined,
);

const ctx = (seance: string) => {
  const week = store.currentWeek;
  const slug = programme.value?.slug;
  return {
    date: selected.value,
    seance,
    ...(week !== null && slug !== undefined && { programme: slug, week }),
  };
};

const entryById = (id: string) => store.journal.find((e) => e.id === id);

/** Séance à décaler : retirée aujourd'hui, ou remplacée par une activité faite (sans imprévu). */
const toMove = computed(() => {
  const c = card.value;
  if (!isToday.value) return undefined;
  if (c.state === "dropped" && c.subject.kind === "seance") return c.subject.slug;
  if (c.state !== "done" || c.subject.kind !== "activity") return undefined;
  const e = entryById(c.entryId);
  const slug = e?.kind === "activity" ? e.replaces : undefined;
  const moved = store.journal.some(
    (x) => x.kind === "imprevu" && x.date === selected.value && x.seance === slug,
  );
  return slug !== undefined && !moved ? slug : undefined;
});
const suggestion = computed(() => {
  const b = bundle.value;
  const seance = toMove.value;
  if (!b || seance === undefined) return null;
  const s = moveSuggestion({
    bundle: b,
    date: selected.value,
    today: today.value,
    seance,
    entries: store.journal,
  });
  return s && { ...s, seance };
});

type Mini = {
  key: string;
  title: string;
  icon: Component;
  done: boolean;
  seance?: string;
  /** Dernière déclaration (« Fait » à l'accueil) de cette séance ce jour-là : seule annulable. */
  declaredId?: string;
  activity?: { activity: ActivityEntry["activity"]; label: string; entryId?: string };
};

/** Éléments secondaires du jour (les séances `quick` ont leur carte de pause). */
const secondary = computed<Mini[]>(() => {
  const b = bundle.value;
  const p = programme.value;
  if (!b || !p || !isToday.value) return [];
  const plan = programmeWeek(p, selected.value).plan.days[dayKey.value];
  const items = effectiveItems(plan, selected.value, store.journal, b);
  const main = principalItem({ items });
  return items
    .filter((item) => item !== main)
    .filter((item) => !("seance" in item) || !b.seances.find((s) => s.slug === item.seance)?.quick)
    .map((item, i) => {
      const done = isItemDone(item, selected.value, store.journal);
      if ("seance" in item) {
        const s = b.seances.find((x) => x.slug === item.seance);
        const declared = store.journal.findLast(
          (e) =>
            e.kind === "seance" &&
            e.date === selected.value &&
            e.seance === item.seance &&
            e.status === "declared",
        );
        const real = store.journal.some(
          (e) =>
            e.kind === "seance" &&
            e.date === selected.value &&
            e.seance === item.seance &&
            e.status !== "declared",
        );
        return {
          key: `${i}-${item.seance}`,
          title: titleOf(item.seance),
          icon: seanceIcon(s?.type),
          done,
          seance: item.seance,
          ...(declared && !real && { declaredId: declared.id }),
        };
      }
      const entry = store.journal.findLast(
        (e) => e.kind === "activity" && e.date === selected.value && e.activity === item.activity,
      );
      // Une entrée qui porte une note ou une durée ne s'efface pas d'un tap.
      const removable =
        entry?.kind === "activity" && !entry.note && entry.durationMin === undefined;
      return {
        key: `${i}-${item.activity}`,
        title: item.label,
        icon: activityIcon(item.activity),
        done,
        activity: {
          activity: item.activity,
          label: item.label,
          ...(entry && removable && { entryId: entry.id }),
        },
      };
    });
});

const pauses = computed(() =>
  isToday.value
    ? (bundle.value?.seances ?? [])
        .filter((s) => s.quick)
        .map((s) => ({
          slug: s.slug,
          title: s.title,
          icon: seanceIcon(s.type ?? "bureau"),
          dots: pauseDots(pauseCount(store.journal, today.value, s.slug)),
        }))
    : [],
);

const busy = ref(false);
async function once(fn: () => Promise<unknown>): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await fn();
  } finally {
    busy.value = false;
  }
}

/** `replaces` : séance prévue que celle-ci remplace (SeanceView la relaie au lancement). */
const goSeance = (slug: string, day: Day = dayKey.value, replaces?: string) =>
  router.push({
    name: "seance",
    params: { slug },
    query: { day, ...(replaces !== undefined && { replaces }) },
  });
const goPlayer = (slug: string) => router.push({ name: "player", params: { slug } });

function onStart(): void {
  const c = card.value;
  if (c.state !== "planned" || c.subject.kind !== "seance") return;
  void starter.request(c.subject.slug, dayKey.value, {
    ...(c.replaces !== undefined && { replaces: c.replaces.slug }),
  });
}

function onResume(): void {
  const row = store.session;
  if (row) void goPlayer(row.seance);
}

/** Activités : pas de « Voir » sur leur carte (R9) ; le garde reste. */
function onView(): void {
  const c = card.value;
  if (c.state === "empty" || c.subject.kind !== "seance") return;
  const replaces = c.state === "planned" ? c.replaces?.slug : undefined;
  void goSeance(c.subject.slug, dayKey.value, replaces);
}

/** Activités : pas de « Pas aujourd'hui » (R9) ; sans séance principale, rien n'est écrit. */
function onDrop(): void {
  const slug = mainSlug.value;
  if (slug !== undefined) void once(() => store.addEntry(dropEntry(ctx(slug))));
}

function onUndo(): void {
  const c = card.value;
  if (c.state === "dropped" || c.state === "moved") void once(() => store.removeEntry(c.imprevuId));
}

function onMove(): void {
  const s = suggestion.value;
  if (s) void once(() => store.addEntry(moveEntry({ ...ctx(s.seance), to: s.to })));
}

function onDoneActivity(): void {
  const c = card.value;
  if (c.state !== "planned" || c.subject.kind !== "activity") return;
  const { activity, label } = c.subject;
  void once(() =>
    store.addEntry(
      activityEntry({
        date: selected.value,
        label,
        ...(activity !== undefined && { activity }),
        now: now(),
      }),
    ),
  );
}

/** Feuilles de note : entrée visée (séance ou activité). */
const noteEntry = ref<SeanceEntry | ActivityEntry | null>(null);
const sheetOpen = (kind: "seance" | "activity") =>
  computed({
    get: () => noteEntry.value?.kind === kind,
    set: (o: boolean) => {
      if (!o) noteEntry.value = null;
    },
  });
const noteOpen = sheetOpen("seance");
const activityOpen = sheetOpen("activity");
const seanceNote = computed(() => (noteEntry.value?.kind === "seance" ? noteEntry.value : null));
const activityNote = computed(() =>
  noteEntry.value?.kind === "activity" ? noteEntry.value : null,
);

function onNote(): void {
  const c = card.value;
  if (c.state !== "done" && c.state !== "stopped") return;
  const e = entryById(c.entryId);
  if (e?.kind === "seance" || e?.kind === "activity") noteEntry.value = e;
}

function saveSeanceNote(n: { note: string; pain?: number }): void {
  const e = seanceNote.value && toRaw(seanceNote.value); // IndexedDB ne clone pas un proxy
  if (!e) return;
  void once(() =>
    store.addEntry(
      withNote(e, { note: n.note, ...(n.pain !== undefined && { pain: n.pain }) }, now()),
    ),
  );
}

function saveActivityNote(n: { durationMin?: number; note?: string }): void {
  const e = activityNote.value && toRaw(activityNote.value);
  if (!e) return;
  void once(() =>
    store.addEntry(
      withNote(
        e,
        { note: n.note ?? "", ...(n.durationMin !== undefined && { durationMin: n.durationMin }) },
        now(),
      ),
    ),
  );
}

function onMiniDone(m: Mini): void {
  if (m.seance !== undefined) {
    const seance = m.seance;
    const id = m.declaredId;
    if (m.done && id !== undefined) void once(() => store.removeEntry(id));
    else if (!m.done)
      void once(() =>
        store.addEntry(declaredSeanceEntry({ date: selected.value, seance, now: now() })),
      );
    return;
  }
  const a = m.activity;
  if (!a || (m.done && a.entryId === undefined)) return;
  void once(() =>
    a.entryId !== undefined
      ? store.removeEntry(a.entryId)
      : store.addEntry(
          activityEntry({
            date: selected.value,
            label: a.label,
            ...(a.activity !== undefined && { activity: a.activity }),
            now: now(),
          }),
        ),
  );
}

function onPauseDone(slug: string): void {
  void once(() =>
    store.addEntry(declaredSeanceEntry({ date: today.value, seance: slug, now: now() })),
  );
}

const confirming = ref(false);
async function discard(): Promise<void> {
  await store.discard();
  confirming.value = false;
}
</script>

<template>
  <section class="relative mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <h1 class="sr-only">Accueil</h1>

    <div v-if="!bundle" class="flex flex-col gap-3">
      <p class="text-xl font-semibold">Aucune séance pour l'instant.</p>
      <p class="text-muted-foreground">
        Les séances viennent de l'ordinateur, dans un fichier <code>bundle.zip</code>.
      </p>
      <Button variant="default" size="primary-action" @click="router.push({ name: 'data' })"
        >Importer un bundle</Button
      >
    </div>

    <template v-else>
      <div class="flex items-baseline justify-between gap-2">
        <p class="text-xl font-semibold">{{ month }}</p>
        <p class="text-muted-foreground">{{ dateLine }}</p>
      </div>

      <WeekStrip :days="stripDays" :selected="selected" @select="selected = $event" />

      <div
        v-if="session"
        data-testid="session"
        class="flex flex-col gap-3 rounded-2xl border-2 border-foreground p-4"
      >
        <div>
          <p class="text-xl font-semibold">{{ session.title }}</p>
          <p class="text-muted-foreground">
            {{ session.progress
            }}<template v-if="session.started"> · {{ session.started }}</template>
          </p>
        </div>
        <Button variant="default" size="primary-action" @click="goPlayer(session.slug)"
          >Reprendre</Button
        >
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
        class="flex flex-col gap-3 rounded-2xl border-2 border-foreground p-4"
      >
        <div>
          <p class="text-xl font-semibold">Séance à enregistrer</p>
          <p class="text-muted-foreground">{{ unsaved.title }}</p>
        </div>
        <Button variant="default" size="primary-action" @click="goPlayer(unsaved.slug)"
          >Enregistrer</Button
        >
      </div>

      <DayCard
        :card="card"
        :interactive="interactive"
        @start="onStart"
        @resume="onResume"
        @save="onResume"
        @drop="onDrop"
        @undo="onUndo"
        @view="onView"
        @other="router.push({ name: 'autre' })"
        @note="onNote"
        @done-activity="onDoneActivity"
      />

      <p
        v-if="suggestion"
        data-testid="suggestion"
        class="flex flex-wrap items-center gap-x-2 text-muted-foreground"
      >
        <span>{{ suggestion.text }} ·</span>
        <Button
          type="button"
          variant="link"
          class="min-h-12 px-0 text-base text-foreground underline underline-offset-4"
          @click="onMove"
          >{{ suggestion.action }}</Button
        >
      </p>

      <div v-if="secondary.length" data-testid="secondary" class="flex flex-col gap-2">
        <MiniCard
          v-for="m in secondary"
          :key="m.key"
          :title="m.title"
          :icon="m.icon"
          :done="m.done"
          :hide-view="m.seance === undefined"
          @view="m.seance !== undefined && goSeance(m.seance)"
          @done="onMiniDone(m)"
        />
      </div>

      <div v-for="p in pauses" :key="p.slug" data-testid="pause-bureau">
        <MiniCard
          :title="p.title"
          :sub="p.dots"
          :icon="p.icon"
          @view="goSeance(p.slug)"
          @done="onPauseDone(p.slug)"
        />
      </div>

      <nav aria-label="Pied" class="mt-auto flex gap-6 pt-4">
        <RouterLink
          v-if="programme"
          :to="{ name: 'programme' }"
          class="flex min-h-12 items-center underline underline-offset-4"
          >Programme</RouterLink
        >
        <RouterLink
          :to="{ name: 'seances' }"
          class="flex min-h-12 items-center underline underline-offset-4"
          >Séances</RouterLink
        >
      </nav>
    </template>

    <NoteSheet
      v-model:open="noteOpen"
      :note="seanceNote?.note ?? ''"
      :pain="seanceNote?.pain"
      @save="saveSeanceNote"
    />
    <ActivitySheet
      v-model:open="activityOpen"
      :label="activityNote?.label ?? ''"
      :icon="activityIcon(activityNote?.activity)"
      :minutes="activityNote?.durationMin"
      :note="activityNote?.note"
      @save="saveActivityNote"
    />
    <ReplaceSessionDialog
      :title="starter.pending.value?.title ?? null"
      :unsaved="starter.pending.value?.unsaved ?? false"
      @confirm="starter.confirm"
      @cancel="starter.cancel"
    />
    <p data-testid="version" class="absolute right-2 bottom-1 text-[10px] text-muted-foreground">
      {{ appBuild }}
    </p>
  </section>
</template>
