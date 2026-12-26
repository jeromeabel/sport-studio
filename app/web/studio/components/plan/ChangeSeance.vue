<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { estimateMinutes } from "../../../../domain/minutes";
import { planChoices, replaceItem } from "../../../../domain/plan-choices";
import { minutesText } from "../../../../domain/dose-view";
import { SORTE_LABEL, type PlanContext } from "../../../../domain/plan-grid";
import type { Day, DayItem } from "../../../../domain/schema";
import { daysOfWeek } from "../../../../domain/week-type";
import { activityCover, seanceCover } from "../../../lib/covers";
import { capital, DAY_NAME } from "../../programme";
import { useProgrammeDrafts } from "../../programme-drafts";
import { useStudioStore } from "../../store";

/** Trois séances possibles pour ce jour, cette semaine seule ou jusqu'à la fin du plan. */
const props = defineProps<{
  context: PlanContext;
  week: number;
  day: Day;
  /** Ce qu'on remplace ; `null` : le jour est libre. */
  old: DayItem | null;
}>();
const emit = defineEmits<{ done: [chosen: DayItem | null] }>();
const store = useStudioStore();
const drafts = useProgrammeDrafts();

const following = ref(true);
const span = computed(() => ({
  from: props.week,
  to: following.value ? props.context.programme.weeks : props.week,
}));
const seanceOf = (i: DayItem) =>
  "seance" in i ? props.context.seances.find((s) => s.slug === i.seance) : undefined;
const titleOf = (i: DayItem) => ("seance" in i ? (seanceOf(i)?.title ?? i.seance) : i.label);
const alone = computed(() => {
  const plan = drafts.entry?.draft.plan;
  return !plan || (daysOfWeek(plan, props.week)[props.day]?.items.length ?? 0) < 2;
});

const choices = computed(() =>
  planChoices(
    props.context,
    store.state?.regles.items ?? [],
    { week: props.week, day: props.day },
    span.value,
    props.old,
  ).map((c) => {
    const seance = seanceOf(c.item);
    const minutes =
      "activity" in c.item
        ? c.item.minutes && minutesText(c.item.minutes)
        : seance && `${estimateMinutes(seance)} min`;
    return {
      ...c,
      cover: "activity" in c.item ? activityCover(c.item.activity) : seance && seanceCover(seance),
      about: [c.sorte && SORTE_LABEL[c.sorte], minutes].filter(Boolean).join(" · "),
    };
  }),
);

function put(next: DayItem | null): void {
  const { week, day, old } = props;
  const plan = drafts.entry && replaceItem(drafts.entry.draft.plan, day, span.value, old, next);
  if (!plan) return;
  const names = (daysOfWeek(plan, week)[day]?.items ?? []).map(titleOf).join(" + ");
  drafts.editPlan(() => plan, { toast: `${capital(DAY_NAME[day])} : ${names || "repos"}` });
  emit("done", next);
}

const title = ref<HTMLElement | null>(null);
onMounted(() => title.value?.focus({ preventScroll: true }));
</script>

<template>
  <div>
    <h3 ref="title" tabindex="-1" class="mt-4 text-2xl leading-tight font-bold outline-none">
      {{ old ? `À la place de « ${titleOf(old)} »` : "Mettre une séance" }}
    </h3>
    <div class="my-4 flex flex-wrap gap-2">
      <button type="button" class="chip" :aria-pressed="!following" @click="following = false">
        Semaine {{ week }} seulement
      </button>
      <button type="button" class="chip" :aria-pressed="following" @click="following = true">
        Semaine {{ week }} et les suivantes
      </button>
    </div>
    <div class="grid gap-2">
      <button
        v-for="c in choices"
        :key="JSON.stringify(c.item)"
        type="button"
        class="option"
        data-choice
        @click="put(c.item)"
      >
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">{{ c.title }}</span>
          <span class="block text-sm text-muted-foreground">{{ c.about }}</span>
          <span v-if="c.alert" class="block text-sm text-status-warning">{{ c.alert }}</span>
        </span>
        <span class="image" :class="{ plate: c.cover }"
          ><img v-if="c.cover" :src="c.cover" alt=""
        /></span>
      </button>
      <button v-if="old" type="button" class="option" data-testid="rest" @click="put(null)">
        <span>
          <span class="block font-semibold">{{ alone ? "Repos" : "Retirer du jour" }}</span>
          <span class="block text-sm text-muted-foreground">{{
            alone ? "Rien ce jour-là" : "Le reste du jour ne change pas"
          }}</span>
        </span>
      </button>
    </div>
    <button type="button" class="chip mt-4 font-semibold" @click="emit('done', old)">
      Garder comme avant
    </button>
  </div>
</template>

<style scoped>
.chip {
  min-height: 2.5rem;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
}
.chip[aria-pressed="true"] {
  border-color: var(--foreground);
  background: var(--foreground);
  color: var(--background);
}
.option {
  display: flex;
  min-height: 5.75rem;
  align-items: center;
  gap: 0.9rem;
  border: 1px solid var(--border-strong);
  border-radius: 1rem;
  padding: 0.6rem 0.6rem 0.6rem 1rem;
  text-align: left;
}
.image {
  display: grid;
  grid-template: 100% / 100%;
  width: 5.5rem;
  height: 4.5rem;
  flex: none;
  place-items: center;
  overflow: hidden;
  border-radius: 0.6rem;
}
.image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
