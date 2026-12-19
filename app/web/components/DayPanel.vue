<script setup lang="ts">
import { computed, ref, toRaw, type Component } from "vue";
import { useRouter, type RouteLocationRaw } from "vue-router";
import { cardSession, dayCard, type DayCard as Card } from "../../domain/day-card";
import {
  activityEntry,
  declaredSeanceEntry,
  dropEntry,
  firstFreeDay,
  moveEntry,
  withImprevuNote,
  dayNoteEntry,
  dayNoteOf,
  noteTarget,
  undeclare,
  withNote,
} from "../../domain/gestures";
import {
  DAILY_LABEL,
  SECONDARY_LABEL,
  dailyRows,
  hasSteps,
  pauseRows,
  seanceDayState,
} from "../../domain/day-extras";
import { modifyChoices, type ModifyChoice } from "../../domain/modify";
import { exerciseAt } from "../../domain/player";
import { dateOfMs, isSessionActive, startedLabel } from "../../domain/home";
import type { ActivityEntry, SeanceEntry } from "../../domain/journal";
import type { Day } from "../../domain/schema";
import {
  dayOf,
  effectiveItems,
  isItemDone,
  itemKey,
  principalItem,
  programmeWeek,
  sameActivity,
} from "../../domain/week";
import { Plus } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import ActivitySheet from "@/components/ActivitySheet.vue";
import DayCard from "@/components/DayCard.vue";
import DayRow from "@/components/DayRow.vue";
import ModifySheet from "@/components/ModifySheet.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import PauseLine from "@/components/PauseLine.vue";
import UndoBanner from "@/components/UndoBanner.vue";
import { activityIcon, dailyIcon, seanceIcon } from "../lib/seance-icons";
import { useSignals } from "../composables/useSignals";
import { useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";
import { useUndoStore } from "../stores/undo";

/** Un jour : sa carte, ses gestes selon le mode (aujourd'hui, passé, à venir) et ses à-côtés. */
const props = defineProps<{
  date: string;
  /** Le slot « card » prend la place de la carte du jour, tant qu'elle n'a rien à montrer de fait. */
  replaceCard?: boolean;
}>();

const store = useAppStore();
const router = useRouter();
const undo = useUndoStore();
const celebration = useCelebrationStore();
const signals = useSignals();

/** Élément principal déclaré aujourd'hui : la fête, comme au bout du lecteur. Un jour passé, non. */
function celebrate(id: string): void {
  if (!isToday.value) return;
  signals.finale();
  celebration.show(id);
}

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

/** Carte remplacée : jamais une séance faite, commencée, retirée, décalée ou changée. */
const replaced = computed(() => {
  const c = card.value;
  return (
    props.replaceCard === true &&
    (c.state === "empty" || (c.state === "planned" && c.replaces === undefined))
  );
});

const entryById = (id: string) => store.journal.find((e) => e.id === id);
const cardEntry = computed(() => {
  const c = card.value;
  return c.state === "done" || c.state === "stopped" ? entryById(c.entryId) : undefined;
});
/** « Fait » déclaré (séance ou activité), avec ou sans note : il se défait. */
const undoable = computed(() => {
  const e = cardEntry.value;
  if (card.value.state !== "done" || (e?.kind !== "seance" && e?.kind !== "activity")) return false;
  return undeclare(e, store.journal, now()) !== undefined;
});
/** La carte montre-t-elle déjà la séance en cours (ou sa reprise) ? */
const cardHoldsSession = computed(
  () =>
    card.value.state === "running" ||
    (card.value.state === "stopped" && card.value.resumeAt !== undefined),
);

/** Éléments du jour vu (programme ou décalés), hors programme : aucun. */
const items = computed(() => {
  const b = bundle.value;
  const w = pw.value;
  if (!b || !w) return [];
  return effectiveItems(w.plan.days[dayKey.value], props.date, store.journal, b);
});
const mainItem = computed(() => principalItem({ items: items.value }));
const mainKey = computed(() => (mainItem.value ? itemKey(mainItem.value) : undefined));
const mainSlug = computed(() =>
  mainItem.value && "seance" in mainItem.value ? mainItem.value.seance : undefined,
);

/**
 * Séance du jour arrêtée, puis changée, reportée ou retirée : on ne repropose pas de la reprendre.
 * « Modifier » la remet sur la carte, avec son « Reprendre ».
 */
const leftBehind = computed(() => {
  const slug = store.session?.seance;
  return (
    slug !== undefined &&
    slug === mainSlug.value &&
    store.journal.some(
      (e) =>
        e.kind === "seance" && e.date === props.date && e.seance === slug && e.status === "stopped",
    )
  );
});

/** Séance en cours d'une autre séance (aujourd'hui) : bloc à part, « Reprendre ». */
const session = computed(() => {
  const row = store.session;
  if (!isToday.value || !row || !isSessionActive(row) || cardHoldsSession.value) return null;
  if (leftBehind.value) return null;
  const { n, of } = exerciseAt(row.plan, row.state.stepIndex);
  return {
    slug: row.seance,
    title: titleOf(row.seance),
    progress: `Exercice ${n} sur ${of}`,
    started: startedLabel(dateOfMs(row.state.startedAt), today.value),
  };
});

const ctx = (seance: string) => {
  const week = pw.value?.week;
  const slug = programme.value?.slug;
  return {
    date: props.date,
    seance,
    ...(week !== undefined && slug !== undefined && { programme: slug, week }),
  };
};

type Mini = {
  key: string;
  title: string;
  icon: Component;
  done: boolean;
  sub?: string;
  to?: RouteLocationRaw;
  seance?: string;
  /** Séance à étapes, aujourd'hui : ▶ ouvre la fiche au lieu de basculer « Fait ». */
  play?: boolean;
  /** Entrée du jour que la rangée montre (la dernière) ; les autres restent à « Aussi ». */
  entryId?: string;
  /** Dernière déclaration (« Fait ») de cette séance ce jour-là : seule annulable. */
  declaredId?: string;
  activity?: { activity: ActivityEntry["activity"]; label: string; entryId?: string };
};

const seanceRoute = (slug: string): RouteLocationRaw => ({
  name: "seance",
  params: { slug },
  query: { date: props.date },
});

/** Éléments secondaires du programme (jours à venir compris) ; `quick` et `daily` ont leur place. */
const secondary = computed<Mini[]>(() => {
  const b = bundle.value;
  if (!b) return [];
  const main = mainItem.value;
  const date = props.date;
  return (
    items.value
      // Carte remplacée : la séance du jour passe en rangée, elle reste à portée.
      .filter((item) => item !== main || replaced.value)
      .filter((item) => {
        if (!("seance" in item)) return true;
        const s = b.seances.find((x) => x.slug === item.seance);
        return !s?.quick && !s?.daily;
      })
      .map((item, i) => {
        if ("seance" in item) {
          const s = b.seances.find((x) => x.slug === item.seance);
          return {
            key: `${i}-${item.seance}`,
            title: titleOf(item.seance),
            icon: seanceIcon(s?.type),
            ...(s?.minutes !== undefined && { sub: `${s.minutes} min` }),
            to: seanceRoute(item.seance),
            seance: item.seance,
            play: isToday.value && !!s && hasSteps(s),
            ...seanceDayState(store.journal, date, item.seance),
            // `replaces` compte (séance légère, activité à la place) ; une séance arrêtée non.
            done: isItemDone(item, date, store.journal),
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
          done: isItemDone(item, date, store.journal),
          ...(entry && { entryId: entry.id }),
          activity: {
            activity: item.activity,
            label: item.label,
            ...(removable && { entryId: removable.id }),
          },
        };
      })
  );
});

/** « Petits plus » : séances `daily` (hors élément principal) puis pauses. */
const daily = computed(() => {
  const b = bundle.value;
  if (!b) return [];
  return dailyRows({
    bundle: b,
    entries: store.journal,
    date: props.date,
    today: today.value,
    ...(mainSlug.value !== undefined && { mainSlug: mainSlug.value }),
  });
});
const pauses = computed(() => {
  const b = bundle.value;
  if (!b) return [];
  return pauseRows({ bundle: b, entries: store.journal, date: props.date, today: today.value });
});

const canToggle = computed(() => mode.value !== "future");
/** Un jour passé ne montre que ce qui a été fait : fait ou commencé, jamais la liste du reste (lot 15). */
const isPast = computed(() => mode.value === "past");
const secondaryRows = computed(() =>
  secondary.value.filter((m) => m.done || m.entryId || !isPast.value),
);
const dailyShown = computed(() => daily.value.filter((r) => r.done || r.entryId || !isPast.value));

/** Entrées déjà montrées par la carte ou une rangée : la page du jour ne les répète pas. */
const shownIds = computed<string[]>(() => {
  const ids = cardEntry.value ? [cardEntry.value.id] : [];
  for (const m of [...secondaryRows.value, ...dailyShown.value])
    if (m.entryId !== undefined) ids.push(m.entryId);
  return ids;
});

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

/** Page des choix : à la place de l'élément du jour, ou en plus (`add`). */
function onOther(add = false): void {
  const query = { ...(!isToday.value && { date: props.date }), ...(add && { ajout: "1" }) };
  void router.push({ name: "autre", ...(Object.keys(query).length > 0 && { query }) });
}

/** « Commencer » ouvre la fiche (lot 14b) : la séance se lance de là, jamais de la carte. */
function onStart(): void {
  const c = card.value;
  if (c.state !== "planned" || c.subject.kind !== "seance") return;
  void goSeance(c.subject.slug, c.replaces?.slug);
}

function onResume(): void {
  const row = store.session;
  if (row) void goPlayer(row.seance);
}

/** Le titre et l'image ouvrent la fiche, dans tous les états ; elle mène au détail de ce qui est fait. */
function onView(): void {
  const c = card.value;
  if (c.state === "empty" || c.subject.kind !== "seance") return;
  const replaces = c.state === "planned" ? c.replaces?.slug : undefined;
  void goSeance(c.subject.slug, replaces);
}

const modifyOpen = ref(false);
/**
 * Élément que la feuille « Modifier » vise (slug de séance ou identifiant d'activité) : le
 * principal du jour, ou la séance qu'une activité faite remplace et qui n'est pas déjà reportée.
 */
const modifyKey = computed(() => {
  const c = card.value;
  if (c.state !== "done") return mainKey.value;
  const e = cardEntry.value;
  // Une activité principale remplacée ne se reporte pas : c'est un geste de séance.
  if (e?.kind !== "activity" || mainSlug.value === undefined) return undefined;
  const moved = store.journal.some(
    (x) =>
      x.kind === "imprevu" &&
      x.date === props.date &&
      x.seance === e.replaces &&
      x.choice === "moved",
  );
  return moved ? undefined : e.replaces;
});
const choices = computed<ModifyChoice[]>(() => {
  const b = bundle.value;
  const { state } = card.value;
  if (!b || state === "empty" || state === "running") return [];
  const key = modifyKey.value;
  const to =
    key !== undefined
      ? firstFreeDay({
          bundle: b,
          date: props.date,
          today: today.value,
          seance: key,
          entries: store.journal,
        })
      : undefined;
  return modifyChoices({
    state,
    mode: mode.value,
    today: today.value,
    target: key !== undefined,
    ...(to !== undefined && { moveTo: to }),
    undoable: undoable.value,
  });
});
/** Seul « Changer » reste : pas de feuille, la page des choix directement. */
function onModify(): void {
  if (choices.value.length === 1 && choices.value[0]?.id === "change") onOther();
  else modifyOpen.value = true;
}
function onPick(choice: ModifyChoice): void {
  const c = card.value;
  const slug = modifyKey.value;
  switch (choice.id) {
    case "change":
      return onOther();
    case "restore":
      if (c.state === "dropped" || c.state === "moved")
        void once(() => store.removeEntry(c.imprevuId));
      return;
    case "undeclare":
      return onUndeclare();
    case "drop":
      if (slug !== undefined) void once(() => store.addEntry(dropEntry(ctx(slug))));
      return;
    case "move":
      if (slug !== undefined)
        void once(() => store.addEntry(moveEntry({ ...ctx(slug), to: choice.to })));
  }
}

/** « Pas fait » : la note d'abord (gardée au jour), puis l'entrée s'efface. */
function onUndeclare(): void {
  const e = cardEntry.value;
  if (card.value.state !== "done" || (e?.kind !== "seance" && e?.kind !== "activity")) return;
  const undone = undeclare(e, store.journal, now());
  if (!undone) return;
  void once(async () => {
    if (undone.keep) await store.addEntry(undone.keep);
    await store.removeEntry(undone.remove);
  });
}

/** « Fait » : séance déclarée, datée du jour vu (prévue, ou arrêtée sans reprise). */
function onDeclare(): void {
  const c = card.value;
  if ((c.state !== "planned" && c.state !== "stopped") || c.subject.kind !== "seance") return;
  const seance = c.subject.slug;
  const replaces = c.state === "planned" ? c.replaces?.slug : undefined;
  const entry = declaredSeanceEntry({
    date: props.date,
    seance,
    now: now(),
    ...(replaces !== undefined && { replaces }),
  });
  signals.unlock();
  void once(async () => {
    await store.addEntry(entry);
    celebrate(entry.id);
  });
}

function onDoneActivity(): void {
  const c = card.value;
  if (c.state !== "planned" || c.subject.kind !== "activity") return;
  const { activity, label } = c.subject;
  const entry = activityEntry({
    date: props.date,
    label,
    ...(activity !== undefined && { activity }),
    now: now(),
  });
  signals.unlock();
  void once(async () => {
    await store.addEntry(entry);
    celebrate(entry.id);
  });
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

/** Imprévu que montre la carte (séance laissée ou décalée). */
const cardImprevu = computed(() => {
  const c = card.value;
  if (c.state !== "dropped" && c.state !== "moved") return undefined;
  const e = entryById(c.imprevuId);
  return e?.kind === "imprevu" ? e : undefined;
});
const target = computed(() => {
  const e = cardEntry.value;
  return noteTarget({
    date: props.date,
    ...((e?.kind === "seance" || e?.kind === "activity") && { entry: e }),
    ...(cardImprevu.value && { imprevu: cardImprevu.value }),
  });
});
const dayNote = computed(() => dayNoteOf(store.journal, props.date)?.text);
/** Note du carnet : celle de sa cible ; le point s'allume aussi pour la note du jour. */
const targetNote = computed(() => {
  const t = target.value;
  return t.kind === "day" ? dayNote.value : t.entry.note || undefined;
});
const cardNote = computed(() => targetNote.value || dayNote.value);
/** Note du jour montrée en texte quand la feuille en écrit une autre. */
const otherDayNote = computed(() => (target.value.kind === "day" ? undefined : dayNote.value));
const dayNoteOpen = ref(false);

function onNote(): void {
  const t = target.value;
  if (t.kind === "entry") noteEntry.value = t.entry;
  else dayNoteOpen.value = true;
}

/** Note d'un imprévu qui en porte déjà une, sinon note du jour ; jamais un nouvel imprévu. */
function saveDayNote(n: { note: string }): void {
  const t = target.value;
  if (t.kind === "imprevu") {
    const known = toRaw(t.entry);
    void once(() => store.addEntry(withImprevuNote(known, n.note, now())));
    return;
  }
  if (n.note === "" && dayNote.value === undefined) return;
  const entry = dayNoteEntry({ date: props.date, text: n.note, now: now() });
  void once(() => store.saveEntries([entry]));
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

/** Bascule « Fait » d'une séance : déclare, ou efface la dernière déclaration (jamais une séance faite au lecteur). */
function toggleSeance(r: { slug: string; done: boolean; declaredId?: string }): void {
  const date = props.date;
  const id = r.declaredId;
  if (r.done && id !== undefined) void once(() => store.removeEntry(id));
  else if (!r.done) {
    signals.unlock();
    signals.touch();
    void once(() => store.addEntry(declaredSeanceEntry({ date, seance: r.slug, now: now() })));
  }
}

function onMiniDone(m: Mini): void {
  const date = props.date;
  if (m.seance !== undefined) {
    toggleSeance({
      slug: m.seance,
      done: m.done,
      ...(m.declaredId && { declaredId: m.declaredId }),
    });
    return;
  }
  const a = m.activity;
  if (!a || (m.done && a.entryId === undefined)) return;
  if (a.entryId === undefined) {
    signals.unlock();
    signals.touch();
  }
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

/** « Fait » d'une pause sans étape : notée, bandeau « Annuler » 6 s (magasin `undo`). */
function onPauseDone(slug: string): void {
  const entry = declaredSeanceEntry({ date: today.value, seance: slug, now: now() });
  void once(async () => {
    await store.addEntry(entry);
    undo.show(entry.id, "Fait");
  });
}

function onUndoDeclared(): void {
  const id = undo.current?.id;
  undo.clear();
  if (id !== undefined) void once(() => store.removeEntry(id));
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

    <!-- Slot « card » : remplace seulement la carte du jour (bilan de départ, lots 18 et 20). -->
    <slot v-if="replaced" name="card" :session-shown="session !== null" />
    <DayCard
      v-else
      :card="card"
      :date="date"
      :mode="mode"
      :secondary="session !== null"
      :modifiable="choices.length > 0"
      v-bind="cardNote ? { note: cardNote } : {}"
      @start="onStart"
      @resume="onResume"
      @modify="onModify"
      @view="onView"
      @other="onOther()"
      @note="onNote"
      @done-activity="onDoneActivity"
      @declare="onDeclare"
    />

    <!-- Juste sous la carte : « Le coach a répondu » sur la page d'un jour. -->
    <slot name="under-card" />

    <section v-if="secondaryRows.length" data-testid="secondary" class="flex flex-col gap-2">
      <h2 class="sr-only">{{ SECONDARY_LABEL }}</h2>
      <DayRow
        v-for="m in secondaryRows"
        :key="m.key"
        :title="m.title"
        :icon="m.icon"
        :done="m.done"
        :can-toggle="canToggle"
        :play="m.play === true"
        v-bind="{ ...(m.to && { to: m.to }), ...(m.sub && { sub: m.sub }) }"
        @toggle="onMiniDone(m)"
      />
    </section>

    <section
      v-if="dailyShown.length || pauses.length"
      data-testid="daily"
      class="flex flex-col gap-2"
    >
      <h2 class="sr-only">{{ DAILY_LABEL }}</h2>
      <DayRow
        v-for="r in dailyShown"
        :key="r.slug"
        :title="r.title"
        :icon="dailyIcon(r.type)"
        :done="r.done"
        v-bind="r.minutes !== undefined ? { sub: `${r.minutes} min` } : {}"
        :to="seanceRoute(r.slug)"
        :can-toggle="r.canToggle"
        :play="isToday && r.startable"
        @toggle="toggleSeance(r)"
      />
      <PauseLine
        v-for="p in pauses"
        :key="p.slug"
        data-testid="pause"
        :title="p.title"
        :icon="seanceIcon(p.type)"
        :label="p.label"
        :interactive="p.interactive"
        :to="seanceRoute(p.slug)"
        :play="p.interactive && p.startable"
        @done="onPauseDone(p.slug)"
      />
    </section>

    <!-- Dernière déclaration (« Fait » de la fiche, « Fait » d'une pause) : annulable 6 s. -->
    <!-- Collé au-dessus de la navigation du bas : sur un petit écran, il ne passe plus dessous. -->
    <UndoBanner
      v-if="isToday && undo.current"
      class="sticky bottom-24 z-10"
      :text="undo.current.text"
      @undo="onUndoDeclared"
    />

    <slot :shown-ids="shownIds" :replaced="replaced" />

    <!-- Une séance ou une activité en plus ; un jour vide a déjà ce bouton sur sa carte. -->
    <Button
      v-if="mode !== 'future' && card.state !== 'empty'"
      type="button"
      variant="outline"
      size="xl"
      data-testid="add-extra"
      class="self-start"
      @click="onOther(true)"
    >
      <Plus class="size-5" aria-hidden="true" />
      Ajouter
    </Button>

    <NoteSheet
      v-model:open="noteOpen"
      :note="seanceNote?.note ?? ''"
      :pain="seanceNote?.pain"
      :day-note="otherDayNote"
      @save="saveSeanceNote"
    />
    <NoteSheet
      v-model:open="dayNoteOpen"
      :note="targetNote ?? ''"
      :day-note="otherDayNote"
      hide-pain
      @save="saveDayNote"
    />
    <ActivitySheet
      v-model:open="activityOpen"
      editing
      :label="activityNote?.label ?? ''"
      :icon="activityIcon(activityNote?.activity)"
      :minutes="activityNote?.durationMin"
      :note="activityNote?.note"
      :day-note="otherDayNote"
      @save="saveActivityNote"
    />
    <ModifySheet
      v-model:open="modifyOpen"
      :choices="choices"
      v-bind="mode === 'future' ? { help: 'Ne change que ce jour.' } : {}"
      @pick="onPick"
    />
  </div>
</template>
