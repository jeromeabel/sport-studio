<script setup lang="ts">
import { computed, ref, watch, type Component } from "vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { X } from "@lucide/vue";
import { DAYS, type Day, type DayItem, type DayPlan } from "../../../../domain/schema";
import { principalItem } from "../../../../domain/week";
import { clearException, daysOfWeek } from "../../../../domain/week-type";
import { activityIcon, iconOfSeance } from "../../../lib/seance-icons";
import { seanceImages } from "../../nav";
import { DAY_NAME } from "../../programme";
import { placeItem, useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import {
  dateOf,
  dayChoices,
  itemTitle,
  noteBeside,
  planText,
  repereLabel,
  typeLine,
  weekTitle,
} from "../../programme-view";
import { MENU, MENU_FIELD, MENU_ITEM, MENU_LABEL } from "../desk/ui";
import Duration from "./Duration.vue";

/**
 * Sept jours, toujours les mêmes : la semaine type, ou une semaine précise avec ce qui en
 * diffère. Toute la carte ouvre le menu du jour ; tenir une séance pose les cibles dessus, sans
 * changer sa taille.
 */
const props = defineProps<{ entry: ProgrammeEntry }>();
const drafts = useProgrammeDrafts();

const studio = computed(() => drafts.studio!);
const plan = computed(() => props.entry.draft.plan);
const start = computed(() => props.entry.draft.start);
const week = computed(() => drafts.week);

type Cell = {
  day: Day;
  name: string;
  date: string;
  plan: DayPlan;
  main: { title: string; images: string[]; icon: Component } | null;
  extras: string[];
  /** Sans Markdown ni redite du titre. */
  note: string;
  changed: boolean;
  tests: string[];
};
const cells = computed<Cell[]>(() => {
  const w = plan.value;
  const days = week.value === null ? w.type : daysOfWeek(w, week.value);
  return DAYS.map((day) => {
    const p = days[day] ?? { items: [] };
    const key = principalItem(p);
    const seance =
      key && "seance" in key ? studio.value.seances.find((s) => s.slug === key.seance) : undefined;
    return {
      day,
      name: DAY_NAME[day],
      date:
        week.value === null ? "" : String(Number(dateOf(start.value, week.value, day).slice(8))),
      plan: p,
      main: key
        ? {
            title: itemTitle(key, studio.value),
            images: seance ? seanceImages(seance.phases, studio.value).slice(0, 1) : [],
            icon: "activity" in key ? activityIcon(key.activity) : iconOfSeance(seance ?? {}),
          }
        : null,
      extras: p.items.filter((i) => i !== key).map((i) => itemTitle(i, studio.value)),
      note: noteBeside(p.note, key ? itemTitle(key, studio.value) : ""),
      changed:
        week.value !== null && w.exceptions.some((e) => e.week === week.value && e.day === day),
      tests:
        week.value === null
          ? []
          : w.tests
              .filter((t) => t.week === week.value && t.day === day)
              .map((t) => repereLabel(t.repere, studio.value)),
    };
  });
});

const over = ref<string | null>(null);
watch(
  () => drafts.held,
  () => (over.value = null),
);
function put(c: Cell, main: boolean, item: DayItem | null = drafts.held): void {
  if (!item) return;
  const before = main ? c.main?.title : undefined;
  const title = itemTitle(item, studio.value);
  const next = placeItem(c.plan, item, main);
  drafts.held = null;
  if (next === c.plan) return;
  const toast =
    before && before !== title
      ? `${title} remplace ${before}, ${c.name}.`
      : `${title} : ${c.name}${main ? "" : ", en plus"}.`;
  drafts.setDay(c.day, next, { toast });
}

/** Semaine déjà commencée d'une suite : montrée, jamais modifiée. */
const locked = computed(() => week.value !== null && week.value < drafts.firstWeek);
const line = computed(() =>
  week.value === null
    ? typeLine(plan.value)
    : locked.value
      ? "déjà commencée, elle ne bouge pas"
      : "seulement cette semaine",
);

const choices = computed(() => dayChoices(studio.value));
function choose(c: Cell, main: boolean, e: Event): void {
  const select = e.target as HTMLSelectElement;
  const key = select.value;
  // Le menu sert à poser, pas à dire ce qui y est : la liste au-dessus le dit déjà.
  select.value = "";
  const found = choices.value.flatMap((g) => g.choices).find((x) => x.key === key);
  if (found) put(c, main, found.item);
}

const setItems = (c: Cell, items: DayItem[], toast?: string): void =>
  drafts.setDay(c.day, { ...c.plan, items }, toast ? { toast } : undefined);
const removeAt = (c: Cell, n: number): void =>
  setItems(
    c,
    c.plan.items.filter((_, i) => i !== n),
    `${itemTitle(c.plan.items[n]!, studio.value)} : retiré, ${c.name}.`,
  );
const mainAt = (c: Cell, n: number): void =>
  setItems(
    c,
    c.plan.items.map(({ main: _m, ...i }, k) => (k === n ? { ...i, main: true } : i) as DayItem),
  );
const labelAt = (c: Cell, n: number, label: string): void =>
  drafts.setDay(
    c.day,
    {
      ...c.plan,
      items: c.plan.items.map((i, k) => (k === n && "activity" in i ? { ...i, label } : i)),
    },
    { merge: `label:${week.value}:${c.day}:${n}` },
  );
function setNote(c: Cell, note: string): void {
  const { note: _n, ...rest } = c.plan;
  drafts.setDay(c.day, note ? { ...rest, note } : rest, {
    merge: `note:${week.value}:${c.day}`,
  });
}
const back = (day?: Day): void =>
  drafts.editPlan((w) => clearException(w, week.value!, day), {
    toast: "Revenu à la semaine type.",
  });
const anyChanged = computed(() => cells.value.some((c) => c.changed));
const value = (e: Event): string => (e.target as HTMLInputElement).value;
const target =
  "min-h-9 w-full flex-1 rounded-lg border border-dashed border-border-strong bg-surface text-[13px] font-semibold data-[over=true]:border-solid data-[over=true]:bg-select data-[over=true]:text-select-foreground";
const link = "min-h-9 shrink-0 text-sm font-semibold underline underline-offset-4";
</script>

<template>
  <section aria-label="Calendrier" data-testid="week-calendar">
    <div class="flex h-11 items-center gap-4 px-1">
      <h2 class="min-w-0 flex-1 truncate text-base font-bold" data-testid="week-title">
        {{ week === null ? "Semaine type" : weekTitle(start, week) }}
        <span class="text-sm font-normal text-muted-foreground"> · {{ line }} </span>
      </h2>
      <button
        v-if="week !== null && anyChanged && !locked"
        type="button"
        :class="link"
        data-testid="week-reset"
        @click="back()"
      >
        Tout remettre
      </button>
      <button
        v-if="week !== null"
        type="button"
        :class="link"
        data-testid="week-done"
        @click="drafts.week = null"
      >
        Semaine type
      </button>
    </div>
    <Duration :entry class="mb-3" />
    <ol class="grid grid-cols-7 gap-1.5">
      <li
        v-for="c in cells"
        :key="c.day"
        class="relative flex min-h-30 min-w-0 rounded-[14px] border bg-surface"
        :class="c.changed ? 'border-accent ring-1 ring-accent ring-inset' : 'border-border'"
        :data-day="c.day"
      >
        <PopoverRoot>
          <PopoverTrigger
            class="hover-tint flex w-full min-w-0 flex-col justify-start rounded-[13px] p-1.5 text-left"
            :aria-label="`Modifier ${c.name}${c.changed ? ', modifié' : ''} : ${planText(c.plan, studio)}`"
            :disabled="drafts.held !== null || locked"
            data-testid="day-edit"
          >
            <span
              class="flex h-6 items-baseline justify-between gap-1 px-0.5 text-sm font-semibold"
            >
              <span class="first-letter:uppercase">{{ c.name.slice(0, 3) }}.</span>
              <span v-if="c.date" class="text-muted-foreground tabular-nums">{{ c.date }}</span>
              <span v-if="c.changed" class="sr-only">modifié</span>
            </span>
            <span class="block" data-testid="day-main">
              <template v-if="c.main">
                <span
                  class="grid h-14 place-items-center overflow-hidden rounded-lg"
                  :class="c.main.images.length > 0 && 'bg-plate-paper'"
                  aria-hidden="true"
                >
                  <img
                    v-for="src in c.main.images"
                    :key="src"
                    :src="src"
                    alt=""
                    draggable="false"
                    class="h-14 w-full object-contain p-0.5"
                  />
                  <component :is="c.main.icon" v-if="c.main.images.length === 0" class="size-7" />
                </span>
                <span
                  class="mt-1 line-clamp-3 text-sm leading-[18px] font-bold break-words hyphens-auto"
                  :title="c.main.title"
                  >{{ c.main.title }}</span
                >
              </template>
              <span v-else class="grid h-14 place-items-center text-sm text-muted-foreground"
                >Libre</span
              >
            </span>
            <span
              v-if="c.extras.length + c.tests.length > 0 || c.note"
              class="mt-1.5 flex flex-col gap-1 text-[13px] leading-4 text-muted-foreground"
            >
              <span v-for="x in c.extras" :key="x" class="line-clamp-2 break-words" :title="x"
                >+ {{ x }}</span
              >
              <span v-for="t in c.tests" :key="t" class="line-clamp-2 text-foreground" :title="t"
                >Test : {{ t }}</span
              >
              <span v-if="c.note" class="line-clamp-3" :title="c.note">{{ c.note }}</span>
            </span>
          </PopoverTrigger>
          <PopoverPortal>
            <PopoverContent
              align="center"
              :side-offset="4"
              :class="MENU"
              :aria-label="`Modifier ${c.name}`"
            >
              <p class="px-1 pb-1 font-bold first-letter:uppercase">
                {{ c.name }}{{ week === null ? ", chaque semaine" : `, semaine ${week}` }}
              </p>
              <p v-if="c.plan.items.length === 0" class="px-1 py-1.5 text-sm">Rien de prévu.</p>
              <ul>
                <li
                  v-for="(i, n) in c.plan.items"
                  :key="n"
                  class="flex items-center gap-1 border-t border-border py-1 first:border-t-0"
                >
                  <input
                    v-if="'activity' in i"
                    :value="i.label"
                    :aria-label="`Nom de l'activité ${n + 1}`"
                    :class="MENU_FIELD"
                    class="min-w-0 flex-1"
                    @input="labelAt(c, n, value($event))"
                  />
                  <span v-else class="min-w-0 flex-1 px-1 font-semibold">{{
                    itemTitle(i, studio)
                  }}</span>
                  <button
                    type="button"
                    class="h-9 shrink-0 rounded-full border border-border px-2.5 text-sm aria-pressed:bg-select aria-pressed:text-select-foreground"
                    :aria-pressed="principalItem(c.plan) === i"
                    :aria-label="`${itemTitle(i, studio)} : élément principal`"
                    data-testid="item-main"
                    @click="mainAt(c, n)"
                  >
                    Principal
                  </button>
                  <button
                    type="button"
                    class="hover-tint grid size-9 shrink-0 place-items-center rounded-lg"
                    :aria-label="`Retirer ${itemTitle(i, studio)}`"
                    data-testid="item-remove"
                    @click="removeAt(c, n)"
                  >
                    <X class="size-4" aria-hidden="true" />
                  </button>
                </li>
              </ul>
              <label v-for="main in [true, false]" :key="String(main)" :class="MENU_LABEL">
                {{ main ? "Séance principale" : "En plus" }}
                <select
                  :class="MENU_FIELD"
                  :data-testid="main ? 'day-choose-main' : 'day-choose-extra'"
                  @change="choose(c, main, $event)"
                >
                  <option value="">
                    {{ !main ? "Ajouter…" : c.main ? "Remplacer par…" : "Choisir…" }}
                  </option>
                  <optgroup v-for="g in choices" :key="g.title" :label="g.title">
                    <option v-for="x in g.choices" :key="x.key" :value="x.key">
                      {{ x.title }}
                    </option>
                  </optgroup>
                </select>
              </label>
              <label :class="MENU_LABEL">
                Note du jour
                <input
                  :value="c.plan.note ?? ''"
                  :class="MENU_FIELD"
                  data-testid="day-note"
                  @input="setNote(c, value($event))"
                />
              </label>
              <button
                v-if="c.changed"
                type="button"
                :class="MENU_ITEM"
                data-testid="day-reset"
                @click="back(c.day)"
              >
                Revenir à la semaine type
              </button>
            </PopoverContent>
          </PopoverPortal>
        </PopoverRoot>
        <div
          v-if="drafts.held && !locked"
          class="absolute inset-x-1.5 top-7 bottom-1.5 flex flex-col gap-1 bg-surface"
        >
          <button
            v-for="main in [true, false]"
            :key="String(main)"
            type="button"
            :class="target"
            :data-over="over === `${c.day}:${main}`"
            :data-drop="main ? 'main' : 'extra'"
            :aria-label="`${c.name} : ${main ? 'séance principale' : 'en plus'}`"
            @click="put(c, main)"
            @dragover.prevent="over = `${c.day}:${main}`"
            @dragleave="over = null"
            @drop.prevent="put(c, main)"
          >
            {{ main ? "Principal" : "En plus" }}
          </button>
        </div>
      </li>
    </ol>
  </section>
</template>
