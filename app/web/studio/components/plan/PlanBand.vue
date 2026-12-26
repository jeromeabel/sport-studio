<script setup lang="ts">
import type { PlanBand, PlanCell } from "../../../../domain/plan-grid";
import type { Day } from "../../../../domain/schema";
import { DAY_NAME, weeksLabel } from "../../programme";

/** Des semaines qui se suivent avec la même chose ce jour-là, découpées par dose. */
const props = defineProps<{
  band: PlanBand;
  day: Day;
  /** Durée du plan : « chaque semaine » quand une case la couvre. */
  weeks: number;
  /** Semaines de ce jour qui portent un point à regarder. */
  alertWeeks: number[];
  selected: number | null;
  goalName: string | null;
  off: boolean;
}>();
const emit = defineEmits<{ open: [week: number] }>();

const span = (c: { from: number; to: number }) => c.to - c.from + 1;
const alertsIn = (c: PlanCell) => props.alertWeeks.filter((w) => w >= c.from && w <= c.to);
const isOn = (c: PlanCell) =>
  props.selected !== null && props.selected >= c.from && props.selected <= c.to;
const rest = () => props.band.items.length === 0;

/** Combien de temps ça dure, dit une fois : « chaque semaine », « 3 semaines ». */
function lasts(c: PlanCell): string {
  if (span(c) === props.weeks) return "chaque semaine";
  return span(c) > 1 && !alertsIn(c).length ? `${span(c)} semaines` : "";
}
function plain(c: PlanCell): string {
  if (rest()) return span(c) === props.weeks ? "Rien, chaque semaine" : "Rien ce jour-là";
  if (c.text !== null) return "";
  const l = lasts(c) || `${span(c)} semaine${span(c) > 1 ? "s" : ""}`;
  return l.charAt(0).toUpperCase() + l.slice(1);
}
function label(c: PlanCell): string {
  const day = DAY_NAME[props.day];
  const what = c.parts.map((p) => [p.text, p.what].filter(Boolean).join(" ")).join(", ");
  return [
    `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${weeksLabel(c.from, c.to)} : ${props.band.title}`,
    what,
    c.up ? "plus que les semaines d'avant" : "",
    alertsIn(c).length ? "à regarder" : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** La semaine du signe touché, sinon sous le pointeur ; au clavier (`detail` à 0), la première. */
function touch(e: MouseEvent, c: PlanCell): void {
  const mark = (e.target as HTMLElement).closest<HTMLElement>("[data-alert-week]");
  if (mark) return emit("open", Number(mark.dataset.alertWeek));
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const at = e.detail === 0 ? 0 : Math.floor(((e.clientX - box.left) / box.width) * span(c));
  emit("open", c.from + Math.min(span(c) - 1, Math.max(0, at || 0)));
}
</script>

<template>
  <div
    class="band"
    :class="{ narrow: span(band) === 1, rest: rest() }"
    :style="{
      gridColumn: `span ${span(band)}`,
      gridTemplateColumns: `repeat(${span(band)}, minmax(0, 1fr))`,
      '--k': band.sorte ? `var(--sorte-${band.sorte})` : 'transparent',
    }"
    :data-off="off ? '' : undefined"
  >
    <p class="title" :class="{ inverted: band.cells.length === 1 && isOn(band.cells[0]!) }">
      {{ band.title }}<span v-if="goalName && span(band) > 2" class="goal"> · {{ goalName }}</span>
    </p>
    <button
      v-for="c in band.cells"
      :key="c.from"
      type="button"
      class="cell"
      :class="{ up: c.up, on: isOn(c), whole: band.cells.length === 1 }"
      :style="{ gridColumn: `span ${span(c)}`, '--marks': alertsIn(c).length }"
      :data-cell="`${day}-${c.from}`"
      :data-off="off ? '' : undefined"
      :aria-pressed="isOn(c)"
      :aria-label="label(c)"
      @click="touch($event, c)"
    >
      <span class="line">
        <template v-for="(p, i) in c.parts" :key="i"
          ><template v-if="i"> · </template><b>{{ p.text }}</b
          ><b v-if="c.up && !i" class="rise"> ↗</b
          ><small v-if="p.what" class="unit">{{ ` ${p.what}` }}</small></template
        ><small v-if="c.text !== null && lasts(c)" class="lasts">, {{ lasts(c) }}</small
        ><small v-if="plain(c)">{{ plain(c) }}</small>
      </span>
      <span
        v-for="(w, i) in alertsIn(c)"
        :key="w"
        class="badge"
        title="À regarder"
        aria-hidden="true"
        :data-alert="`${day}-${w}`"
        :data-alert-week="w"
        :style="{ right: `${0.4 + 1.4 * i}rem` }"
        >!</span
      >
    </button>
  </div>
</template>

<style scoped>
.band {
  position: relative;
  /* Les mêmes colonnes que la grille : une dose commence sous sa semaine. */
  display: grid;
  column-gap: var(--gap);
  height: 4.35rem;
  min-width: 0;
  overflow: hidden;
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--k) 16%, var(--surface));
}
.band.rest {
  background: var(--surface);
}
.band[data-off] {
  opacity: 0.28;
}
.title {
  position: absolute;
  z-index: 1;
  inset: 0.55rem 0.85rem auto;
  overflow: hidden;
  font-weight: 600;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
  pointer-events: none;
}
.goal {
  font-size: var(--text-sm);
  font-weight: 400;
}
.rest .title {
  color: var(--muted-foreground);
  font-weight: 500;
}
.narrow .title {
  inset-inline: 0.7rem 0.3rem;
  font-size: 0.94rem;
}
.cell {
  position: relative;
  min-width: 0;
  overflow: hidden;
  border-radius: inherit;
  padding: 2.05rem 0.85rem 0.3rem;
  text-align: left;
}
.narrow .cell {
  padding-inline: 0.7rem 0.3rem;
}
/* La place des signes est gardée : ils ne couvrent jamais une dose. */
.line {
  margin-right: calc(var(--marks) * 1.4rem);
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.line b {
  font-size: 1.1rem;
}
.line small {
  font-size: var(--text-sm);
  font-weight: 400;
}
/* La hausse et le toucher se peignent sous le titre : lui garde le fond de la bande. */
.cell.up {
  background-image: linear-gradient(
    transparent 1.95rem,
    color-mix(in srgb, var(--k) 26%, transparent) 1.95rem
  );
}
@media (hover: hover) {
  .cell:hover {
    background-image: linear-gradient(
      transparent 1.95rem,
      color-mix(in srgb, var(--foreground) 16%, transparent) 1.95rem
    );
  }
}
.cell.on {
  background-image: linear-gradient(transparent 1.95rem, var(--foreground) 1.95rem);
  color: var(--background);
}
.cell.on.whole {
  background-image: linear-gradient(var(--foreground), var(--foreground));
}
.title.inverted {
  color: var(--background);
}
.cell:focus-visible {
  outline-offset: -3px;
}
.badge {
  position: absolute;
  bottom: 0.55rem;
  display: grid;
  width: 1.25rem;
  height: 1.25rem;
  place-items: center;
  border-radius: 50%;
  background: var(--background);
  color: var(--status-warning);
  font-size: var(--text-sm);
  font-weight: 700;
  line-height: 1;
}
</style>
