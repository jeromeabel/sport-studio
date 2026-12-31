<script setup lang="ts">
import { computed, ref, toRaw, type Component } from "vue";
import { useRouter, type RouteLocationRaw } from "vue-router";
import {
  activityEntry,
  declaredSeanceEntry,
  withImprevuNote,
  dayNoteEntry,
  dayNoteOf,
  noteTarget,
  withNote,
  type Effort,
} from "../../domain/gestures";
import { lastDuration } from "../../domain/other-choices";
import {
  DAILY_LABEL,
  SECONDARY_LABEL,
  dailyRows,
  hasSteps,
  pauseRows,
  seanceDayState,
} from "../../domain/day-extras";
import { minutesText } from "../../domain/dose-view";
import { exerciseAt } from "../../domain/player";
import { dateOfMs, isSessionActive, startedLabel } from "../../domain/home";
import type { ActivityEntry, SeanceEntry } from "../../domain/journal";
import type { Activity } from "../../domain/schema";
import { isItemDone, sameActivity } from "../../domain/week";
import { Button } from "@/components/ui/button";
import AddExtraButton from "@/components/AddExtraButton.vue";
import ActivitySheet from "@/components/ActivitySheet.vue";
import DayCard from "@/components/DayCard.vue";
import DayRow from "@/components/DayRow.vue";
import ExtraFold from "@/components/ExtraFold.vue";
import ModifySheet from "@/components/ModifySheet.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import { type NoteSaved, useSpots } from "@/composables/useSpots";
import PauseLine from "@/components/PauseLine.vue";
import UndoBanner from "@/components/UndoBanner.vue";
import { activityIcon, dailyIcon, seanceIcon } from "../lib/seance-icons";
import { useDayModify } from "../composables/useDayModify";
import { useDayState } from "../composables/useDayState";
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
const day = useDayState(() => props.date);
const { mode, card, cardEntry, items, mainItem, mainSlug } = day;
const isToday = computed(() => mode.value === "today");

const titleOf = (slug: string) => bundle.value?.seances.find((s) => s.slug === slug)?.title ?? slug;
const now = () => new Date().toISOString();

/** Carte remplacée : jamais une séance faite, commencée, retirée, décalée ou changée. */
const replaced = computed(() => {
  const c = card.value;
  return (
    props.replaceCard === true &&
    (c.state === "empty" || (c.state === "planned" && c.replaces === undefined))
  );
});

const entryById = (id: string) => store.journal.find((e) => e.id === id);
/** La carte montre-t-elle déjà la séance en cours (ou sa reprise) ? */
const cardHoldsSession = computed(
  () =>
    card.value.state === "running" ||
    (card.value.state === "stopped" && card.value.resumeAt !== undefined),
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

type Mini = {
  key: string;
  /** Séance du jour dont la carte est prise par le bilan de départ : jamais dans le repli. */
  main?: true;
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
  activity?: { activity: ActivityEntry["activity"]; label: string; entry?: ActivityEntry };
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
        if (item === main || !("seance" in item)) return true;
        const s = b.seances.find((x) => x.slug === item.seance);
        return !s?.quick && !s?.daily;
      })
      .map((item, i) => {
        if ("seance" in item) {
          const s = b.seances.find((x) => x.slug === item.seance);
          return {
            key: `${i}-${item.seance}`,
            ...(item === main && { main: true as const }),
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
        // « Fait » défait d'abord la dernière entrée simple, même si une entrée avec note ou durée
        // est plus récente ; celle-ci ensuite (sa note passe à la note du jour).
        const undoTarget =
          mine.findLast(
            (e) => !e.note && e.durationMin === undefined && e.distanceKm === undefined,
          ) ?? entry;
        return {
          key: `${i}-${item.activity}`,
          ...(item === main && { main: true as const }),
          title: item.label,
          icon: activityIcon(item.activity),
          ...(item.minutes && { sub: minutesText(item.minutes) }),
          done: isItemDone(item, date, store.journal),
          ...(entry && { entryId: entry.id }),
          activity: {
            activity: item.activity,
            label: item.label,
            ...(undoTarget && { entry: undoTarget }),
          },
        };
      })
  );
});

/** « Petits plus » : séances `daily`, hors élément principal. */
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
  return pauseRows({
    bundle: b,
    entries: store.journal,
    date: props.date,
    today: today.value,
  }).filter((p) => !replaced.value || p.slug !== mainSlug.value);
});

const canToggle = computed(() => mode.value !== "future");
/** Un jour passé ne montre que ce qui a été fait : fait ou commencé, jamais la liste du reste (lot 15). */
const isPast = computed(() => mode.value === "past");
const secondaryRows = computed(() =>
  secondary.value.filter((m) => m.done || m.entryId || !isPast.value),
);
const mainRow = computed(() => secondaryRows.value.find((m) => m.main));
const extraRows = computed(() => secondaryRows.value.filter((m) => !m.main));
/** Compte du repli de l'accueil : ses rangées, faites comprises (« Ajouter » n'en est pas une). */
const extraCount = computed(() => extraRows.value.length + pauses.value.length);
const canAdd = computed(() => mode.value !== "future" && card.value.state !== "empty");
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

const {
  open: modifyOpen,
  choices,
  modify: onModify,
  pick: onPick,
} = useDayModify(day, {
  onOther: () => onOther(),
  onEffort: (e) => {
    effortEntry.value = e;
  },
});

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

/** « Fait » d'un footing : la feuille demande d'abord la durée et la distance. */
const asksEffort = (activity: Activity | undefined): activity is "footing" =>
  activity === "footing";
/** Activité pas encore écrite, sa feuille ouverte ; `card` : celle de la carte du jour. */
const pendingActivity = ref<{ activity: Activity; label: string; card: boolean } | null>(null);

function onDoneActivity(): void {
  const c = card.value;
  if (c.state !== "planned" || c.subject.kind !== "activity") return;
  const { activity, label } = c.subject;
  if (asksEffort(activity)) {
    pendingActivity.value = { activity, label, card: true };
    return;
  }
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

/** « Pas fait », aussi en bas de la feuille d'une activité faite. */
const undeclareChoice = computed(() => choices.value.find((c) => c.id === "undeclare"));
function onUndeclare(): void {
  if (undeclareChoice.value) void onPick(undeclareChoice.value);
}

/** Activité faite dont on corrige la durée (et la distance), depuis « Modifier ». */
const effortEntry = ref<ActivityEntry | null>(null);
const activityOpen = computed({
  get: () => pendingActivity.value !== null || effortEntry.value !== null,
  set: (o: boolean) => {
    if (o) return;
    effortEntry.value = null;
    pendingActivity.value = null;
  },
});

/** Carnet : le mot de l'entrée visée (séance ou activité), jamais sa durée. */
const noteEntry = ref<SeanceEntry | ActivityEntry | null>(null);
const noteOpen = computed({
  get: () => noteEntry.value !== null,
  set: (o: boolean) => {
    if (!o) noteEntry.value = null;
  },
});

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
const { spots, spotEntries } = useSpots(() => props.date);

function onNote(): void {
  const t = target.value;
  if (t.kind === "entry") noteEntry.value = t.entry;
  else dayNoteOpen.value = true;
}

/** Note d'un imprévu qui en porte déjà une, sinon note du jour ; jamais un nouvel imprévu. */
function saveDayNote(n: NoteSaved): void {
  const t = target.value;
  const said = spotEntries(n.spots);
  if (t.kind === "imprevu") {
    const known = toRaw(t.entry);
    const next = withImprevuNote(known, n.note, now());
    void once(() => store.saveEntries([next, ...said]));
    return;
  }
  const changed = n.note !== (dayNote.value ?? "");
  if (!changed && said.length === 0) return;
  const entry = dayNoteEntry({ date: props.date, text: n.note, now: now() });
  void once(() => store.saveEntries([...(changed ? [entry] : []), ...said]));
}

function saveEntryNote(n: NoteSaved & { pain?: number }): void {
  const e = noteEntry.value && toRaw(noteEntry.value); // IndexedDB ne clone pas un proxy
  if (!e) return;
  const next =
    e.kind === "activity"
      ? withNote(e, { note: n.note }, now())
      : withNote(e, { note: n.note, ...(n.pain !== undefined && { pain: n.pain }) }, now());
  void once(() => store.saveEntries([next, ...spotEntries(n.spots)]));
}

/** Ce que montre la feuille : l'activité à noter, ou celle qu'on corrige. */
const sheetActivity = computed<{ label: string; activity?: Activity | undefined } | null>(
  () => pendingActivity.value ?? effortEntry.value,
);
/** Le footing se note aussi en kilomètres ; rien encore de noté = parcours par défaut. */
const activityDistance = computed(() => {
  if (pendingActivity.value)
    return { ...(bundle.value?.parcours && { list: bundle.value.parcours }), fresh: true };
  const e = effortEntry.value;
  if (e?.activity !== "footing") return undefined;
  return {
    ...(bundle.value?.parcours && { list: bundle.value.parcours }),
    ...(e.distanceKm !== undefined && { km: e.distanceKm }),
    ...(e.parcours !== undefined && { route: e.parcours }),
    fresh: e.durationMin === undefined && e.distanceKm === undefined,
  };
});
function saveEffort(effort: Effort): void {
  const p = pendingActivity.value;
  if (p) {
    const { distanceKm, ...rest } = effort;
    const entry = activityEntry({
      date: props.date,
      activity: p.activity,
      label: p.label,
      ...rest,
      ...(typeof distanceKm === "number" && { distanceKm }),
      now: now(),
    });
    signals.unlock();
    if (!p.card) signals.touch();
    void once(async () => {
      await store.addEntry(entry);
      if (p.card) celebrate(entry.id);
    });
    return;
  }
  const e = effortEntry.value && toRaw(effortEntry.value);
  if (!e) return;
  void once(() => store.addEntry(withNote(e, { note: e.note ?? "", ...effort }, now())));
}

/** Bascule « Fait » d'une séance : déclare, ou défait la dernière déclaration, note gardée au jour (jamais une séance faite au lecteur). */
function toggleSeance(r: { slug: string; done: boolean; declaredId?: string }): void {
  const date = props.date;
  const declared = r.declaredId === undefined ? undefined : entryById(r.declaredId);
  if (r.done && declared?.kind === "seance") void once(() => store.undoDone(declared));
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
  if (!a) return;
  const done = a.entry;
  if (!done) {
    // Faite autrement (une activité à la place) : rien à défaire ici.
    if (m.done) return;
    if (asksEffort(a.activity)) {
      pendingActivity.value = { activity: a.activity, label: a.label, card: false };
      return;
    }
    signals.unlock();
    signals.touch();
  }
  void once(() =>
    done
      ? store.undoDone(done)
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

    <p v-if="isToday && card.state === 'done'" data-testid="day-held" class="text-base">
      C'est tenu pour aujourd'hui. Le reste est en plus.
    </p>

    <!-- Juste sous la carte : bilan de départ à l'accueil, « Le coach a répondu » sur un jour. -->
    <slot name="under-card" :replaced="replaced" />

    <DayRow
      v-if="mainRow"
      data-testid="main-row"
      :title="mainRow.title"
      :icon="mainRow.icon"
      :done="mainRow.done"
      :can-toggle="canToggle"
      :play="mainRow.play === true"
      v-bind="{
        ...(mainRow.to && { to: mainRow.to }),
        ...(mainRow.sub && { sub: mainRow.sub }),
      }"
      @toggle="onMiniDone(mainRow)"
    />

    <section v-if="dailyShown.length" data-testid="daily" class="flex flex-col gap-2">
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
    </section>

    <!-- Aujourd'hui, une seule chose suffit : le reste est replié. Un autre jour, tout se lit. -->
    <component
      :is="isToday ? ExtraFold : 'div'"
      v-if="extraCount > 0"
      v-bind="isToday ? { count: extraCount } : { class: 'flex flex-col gap-2' }"
    >
      <section v-if="extraRows.length" data-testid="secondary" class="flex flex-col gap-2">
        <h2 class="sr-only">{{ SECONDARY_LABEL }}</h2>
        <DayRow
          v-for="m in extraRows"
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
      <AddExtraButton v-if="isToday && canAdd" @click="onOther(true)" />
    </component>

    <!-- Dernière déclaration (« Fait » de la fiche, « Fait » d'une pause) : annulable 6 s. -->
    <!-- Collé au-dessus de la navigation du bas : sur un petit écran, il ne passe plus dessous. -->
    <UndoBanner
      v-if="isToday && undo.current"
      class="sticky bottom-24 z-10"
      :text="undo.current.text"
      @undo="onUndoDeclared"
    />

    <slot :shown-ids="shownIds" :replaced="replaced" />

    <!-- Sans repli où la ranger ; un jour vide a déjà ce bouton sur sa carte. -->
    <AddExtraButton v-if="canAdd && !(isToday && extraCount > 0)" @click="onOther(true)" />

    <NoteSheet
      v-model:open="noteOpen"
      :note="noteEntry?.note ?? ''"
      v-bind="noteEntry?.kind === 'seance' ? { pain: noteEntry.pain } : { hidePain: true }"
      :day-note="otherDayNote"
      :spots="spots"
      @save="saveEntryNote"
    />
    <NoteSheet
      v-model:open="dayNoteOpen"
      :note="targetNote ?? ''"
      :day-note="otherDayNote"
      :spots="spots"
      hide-pain
      @save="saveDayNote"
    />
    <ActivitySheet
      v-model:open="activityOpen"
      :editing="pendingActivity === null"
      :label="sheetActivity?.label ?? ''"
      :icon="activityIcon(sheetActivity?.activity)"
      :minutes="
        effortEntry?.durationMin ??
        (sheetActivity ? lastDuration(store.journal, sheetActivity.label) : undefined)
      "
      :distance="activityDistance"
      :undoable="pendingActivity === null && undeclareChoice !== undefined"
      @save="saveEffort"
      @undo="onUndeclare"
    />
    <ModifySheet
      v-model:open="modifyOpen"
      :choices="choices"
      v-bind="mode === 'future' ? { help: 'Ne change que ce jour.' } : {}"
      @pick="onPick"
    />
  </div>
</template>
