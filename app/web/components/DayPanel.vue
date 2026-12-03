<script setup lang="ts">
import { computed, ref, toRaw, type Component } from "vue";
import { useRouter } from "vue-router";
import { cardSession, dayCard, type DayCard as Card } from "../../domain/day-card";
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
import { dateOfMs, isSessionActive, startedLabel } from "../../domain/home";
import type { ActivityEntry, SeanceEntry } from "../../domain/journal";
import type { Day } from "../../domain/schema";
import {
  dayOf,
  effectiveItems,
  isItemDone,
  principalItem,
  programmeWeek,
  sameActivity,
} from "../../domain/week";
import { Button } from "@/components/ui/button";
import ActivitySheet from "@/components/ActivitySheet.vue";
import DayCard from "@/components/DayCard.vue";
import MiniCard from "@/components/MiniCard.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import ReplaceSessionDialog from "@/components/ReplaceSessionDialog.vue";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useStartSession } from "../composables/useStartSession";
import { useAppStore } from "../stores/app";

/** Un jour : sa carte, ses gestes selon le mode (aujourd'hui, passé, à venir) et ses à-côtés. */
const props = defineProps<{ date: string }>();

const store = useAppStore();
const router = useRouter();
const starter = useStartSession();

const bundle = computed(() => store.bundle);
const today = computed(() => store.today);
const programme = computed(() => bundle.value?.programme ?? null);
const mode = computed<"today" | "past" | "future">(() =>
  props.date === today.value ? "today" : props.date < today.value ? "past" : "future",
);
const isToday = computed(() => mode.value === "today");
const dayKey = computed<Day>(() => dayOf(props.date));

const titleOf = (slug: string) => bundle.value?.seances.find((s) => s.slug === slug)?.title ?? slug;
const now = () => new Date().toISOString();

/** Semaine du programme au jour vu ; hors programme, `null` et rien de prévu. */
const pw = computed(() => {
  const p = programme.value;
  if (!p) return null;
  const w = programmeWeek(p, props.date);
  return w.phase === "during" ? w : null;
});

/** Séance en cours vue par la carte. */
const sessionView = computed(() => cardSession(store.session));

const card = computed<Card>(() => {
  const b = bundle.value;
  if (!b) return { state: "empty" };
  return dayCard({
    bundle: b,
    entries: store.journal,
    adjustments: store.adjustments,
    date: props.date,
    today: today.value,
    week: pw.value?.week ?? null,
    session: sessionView.value,
  });
});

const entryById = (id: string) => store.journal.find((e) => e.id === id);
const cardEntry = computed(() => {
  const c = card.value;
  return c.state === "done" || c.state === "stopped" ? entryById(c.entryId) : undefined;
});
const declared = computed(() => card.value.state === "done" && card.value.declared);
/** Séance faite au lecteur avec ses exercices : « Voir » ouvre le détail de l'entrée. */
const viewable = computed(() => {
  const e = cardEntry.value;
  return e?.kind === "seance" && e.status !== "declared" && e.steps.length > 0;
});

/** La carte montre-t-elle déjà la séance en cours (ou sa reprise) ? */
const cardHoldsSession = computed(
  () =>
    card.value.state === "running" ||
    (card.value.state === "stopped" && card.value.resumeAt !== undefined),
);

/** Séance en cours d'une autre séance (aujourd'hui) : bloc à part, « Reprendre ». */
const session = computed(() => {
  const row = store.session;
  if (!isToday.value || !row || !isSessionActive(row) || cardHoldsSession.value) return null;
  return {
    slug: row.seance,
    title: titleOf(row.seance),
    progress: `Exercice ${Math.min(row.state.stepIndex + 1, row.plan.length)} sur ${row.plan.length}`,
    started: startedLabel(dateOfMs(row.state.startedAt), today.value),
  };
});

/** Éléments du jour vu (programme ou décalés), hors programme : aucun. */
const items = computed(() => {
  const b = bundle.value;
  const w = pw.value;
  if (!b || !w) return [];
  return effectiveItems(w.plan.days[dayKey.value], props.date, store.journal, b);
});
const mainItem = computed(() => principalItem({ items: items.value }));
const mainSlug = computed(() =>
  mainItem.value && "seance" in mainItem.value ? mainItem.value.seance : undefined,
);

const ctx = (seance: string) => {
  const week = pw.value?.week;
  const slug = programme.value?.slug;
  return {
    date: props.date,
    seance,
    ...(week !== undefined && slug !== undefined && { programme: slug, week }),
  };
};

/** Séance à décaler : retirée, ou remplacée par une activité faite (sans imprévu) ; pas au passé. */
const toMove = computed(() => {
  const c = card.value;
  if (mode.value === "past") return undefined;
  if (c.state === "dropped" && c.subject.kind === "seance") return c.subject.slug;
  if (c.state !== "done" || c.subject.kind !== "activity") return undefined;
  // « Décaler » est un geste de séance : une activité principale remplacée ne se décale pas.
  if (mainItem.value && !("seance" in mainItem.value)) return undefined;
  const e = entryById(c.entryId);
  const slug = e?.kind === "activity" ? e.replaces : undefined;
  const moved = store.journal.some(
    (x) => x.kind === "imprevu" && x.date === props.date && x.seance === slug,
  );
  return slug !== undefined && !moved ? slug : undefined;
});
const suggestion = computed(() => {
  const b = bundle.value;
  const seance = toMove.value;
  if (!b || seance === undefined) return null;
  const s = moveSuggestion({
    bundle: b,
    date: props.date,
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
  /** Entrée du jour que la mini-carte montre (la dernière) ; les autres restent à « Aussi ». */
  entryId?: string;
  /** Dernière déclaration (« Fait ») de cette séance ce jour-là : seule annulable. */
  declaredId?: string;
  activity?: { activity: ActivityEntry["activity"]; label: string; entryId?: string };
};

/** Éléments secondaires : aujourd'hui et jours passés (les séances `quick` ont leur pause). */
const secondary = computed<Mini[]>(() => {
  const b = bundle.value;
  if (!b || mode.value === "future") return [];
  const main = mainItem.value;
  const date = props.date;
  return items.value
    .filter((item) => item !== main)
    .filter((item) => !("seance" in item) || !b.seances.find((s) => s.slug === item.seance)?.quick)
    .map((item, i) => {
      const done = isItemDone(item, date, store.journal);
      if ("seance" in item) {
        const s = b.seances.find((x) => x.slug === item.seance);
        const same = (e: (typeof store.journal)[number]) =>
          e.kind === "seance" && e.date === date && e.seance === item.seance;
        const declaredEntry = store.journal.findLast(
          (e) => same(e) && e.kind === "seance" && e.status === "declared",
        );
        // Arrêtée : ne tient pas la mini-carte, sa déclaration (« Fait ») reste annulable.
        const real = store.journal.findLast(
          (e) =>
            same(e) && e.kind === "seance" && e.status !== "declared" && e.status !== "stopped",
        );
        const stopped = store.journal.findLast(
          (e) => same(e) && e.kind === "seance" && e.status === "stopped",
        );
        const shown = real ?? declaredEntry ?? stopped;
        return {
          key: `${i}-${item.seance}`,
          title: titleOf(item.seance),
          icon: seanceIcon(s?.type),
          done,
          seance: item.seance,
          ...(shown && { entryId: shown.id }),
          ...(declaredEntry && !real && { declaredId: declaredEntry.id }),
        };
      }
      const mine = store.journal.filter(
        (e): e is ActivityEntry =>
          e.kind === "activity" && e.date === date && sameActivity(e, item),
      );
      const entry = mine.at(-1);
      // Une entrée qui porte une note ou une durée ne s'efface pas d'un tap : « Fait » vise la
      // dernière entrée simple, même si une entrée avec note est plus récente.
      const removable = mine.findLast((e) => !e.note && e.durationMin === undefined);
      return {
        key: `${i}-${item.activity}`,
        title: item.label,
        icon: activityIcon(item.activity),
        done,
        ...(entry && { entryId: entry.id }),
        activity: {
          activity: item.activity,
          label: item.label,
          ...(removable && { entryId: removable.id }),
        },
      };
    });
});

/** Entrées déjà montrées par la carte ou une mini-carte : la page du jour ne les répète pas. */
const shownIds = computed<string[]>(() => {
  const ids = cardEntry.value ? [cardEntry.value.id] : [];
  for (const m of secondary.value) if (m.entryId !== undefined) ids.push(m.entryId);
  return ids;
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

/** `replaces` : séance prévue que celle-ci remplace (SeanceView la relaie). */
const goSeance = (slug: string, replaces?: string) =>
  router.push({
    name: "seance",
    params: { slug },
    query: { date: props.date, ...(replaces !== undefined && { replaces }) },
  });
const goPlayer = (slug: string) => router.push({ name: "player", params: { slug } });

function onOther(): void {
  void router.push(
    isToday.value ? { name: "autre" } : { name: "autre", query: { date: props.date } },
  );
}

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

/** Carte faite ou arrêtée au lecteur, jour passé : détail de l'entrée ; sinon la séance. */
function onView(): void {
  const c = card.value;
  if ((c.state === "done" || c.state === "stopped") && viewable.value) {
    void router.push({ name: "entry", params: { date: props.date, id: c.entryId } });
    return;
  }
  if (c.state === "empty" || c.subject.kind !== "seance") return;
  const replaces = c.state === "planned" ? c.replaces?.slug : undefined;
  void goSeance(c.subject.slug, replaces);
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

/** « Je l'ai faite » : séance déclarée, datée du jour vu (prévue, ou arrêtée sans reprise). */
function onDeclare(): void {
  const c = card.value;
  if ((c.state !== "planned" && c.state !== "stopped") || c.subject.kind !== "seance") return;
  const seance = c.subject.slug;
  const replaces = c.state === "planned" ? c.replaces?.slug : undefined;
  void once(() =>
    store.addEntry(
      declaredSeanceEntry({
        date: props.date,
        seance,
        now: now(),
        ...(replaces !== undefined && { replaces }),
      }),
    ),
  );
}

/** « Pas faite finalement » : efface la séance déclarée de la carte. */
function onUndeclare(): void {
  const c = card.value;
  if (c.state === "done" && c.declared) void once(() => store.removeEntry(c.entryId));
}

function onDoneActivity(): void {
  const c = card.value;
  if (c.state !== "planned" || c.subject.kind !== "activity") return;
  const { activity, label } = c.subject;
  void once(() =>
    store.addEntry(
      activityEntry({
        date: props.date,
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
  const e = cardEntry.value;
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
  const date = props.date;
  if (m.seance !== undefined) {
    const seance = m.seance;
    const id = m.declaredId;
    if (m.done && id !== undefined) void once(() => store.removeEntry(id));
    else if (!m.done)
      void once(() => store.addEntry(declaredSeanceEntry({ date, seance, now: now() })));
    return;
  }
  const a = m.activity;
  if (!a || (m.done && a.entryId === undefined)) return;
  void once(() =>
    a.entryId !== undefined
      ? store.removeEntry(a.entryId)
      : store.addEntry(
          activityEntry({
            date,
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
</script>

<template>
  <div class="flex flex-col gap-4">
    <div
      v-if="session"
      data-testid="session"
      class="flex flex-col gap-3 rounded-2xl border-2 border-foreground p-4"
    >
      <div>
        <p class="text-xl font-semibold">{{ session.title }}</p>
        <p class="text-muted-foreground">
          {{ session.progress }}<template v-if="session.started"> · {{ session.started }}</template>
        </p>
      </div>
      <Button variant="default" size="primary-action" @click="goPlayer(session.slug)"
        >Reprendre</Button
      >
    </div>

    <DayCard
      :card="card"
      :mode="mode"
      :secondary="session !== null"
      :declared="declared"
      :viewable="viewable"
      @start="onStart"
      @resume="onResume"
      @drop="onDrop"
      @undo="onUndo"
      @view="onView"
      @other="onOther"
      @note="onNote"
      @done-activity="onDoneActivity"
      @declare="onDeclare"
      @undeclare="onUndeclare"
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

    <slot :shown-ids="shownIds" />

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
      @confirm="starter.confirm"
      @cancel="starter.cancel"
    />
  </div>
</template>
