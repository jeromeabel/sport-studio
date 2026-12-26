<script setup lang="ts">
import { computed } from "vue";
import {
  CHART,
  weightChart,
  type WeightLine,
  type WeightPoint,
} from "../../../../domain/weight-chart";
import { nearDate, num } from "../../profil-text";

/** Courbe des pesées, avec les limites (pointillés) et le but (trait plein). */
const props = defineProps<{ points: WeightPoint[]; lines: WeightLine[]; today: string }>();
const chart = computed(() => weightChart(props.points, props.lines));
const short = (iso: string) =>
  nearDate(iso, props.today)
    .replace("décembre", "déc.")
    .replace("septembre", "sept.")
    .replace("novembre", "nov.")
    .replace("octobre", "oct.")
    .replace("janvier", "janv.")
    .replace("février", "févr.")
    .replace("juillet", "juil.");
const label = computed(
  () =>
    `Poids : ${chart.value.dots.map((d) => `${nearDate(d.date, props.today)}, ${num(d.kg)} kg`).join(" ; ")}`,
);
const line = computed(() => chart.value.dots.map((d) => `${d.x},${d.y}`).join(" "));
</script>

<template>
  <svg
    :viewBox="`0 0 ${CHART.width} ${CHART.height}`"
    role="img"
    :aria-label="label"
    class="chart"
    data-testid="weight-chart"
  >
    <template v-for="m in chart.marks" :key="m.kg">
      <line
        x1="10"
        :x2="CHART.width - 140"
        :y1="m.y"
        :y2="m.y"
        :stroke-dasharray="m.aim ? undefined : '4 5'"
      />
      <text :x="CHART.width - 130" :y="m.textY + 5">{{ m.text }}</text>
    </template>
    <polyline :points="line" />
    <g v-for="d in chart.dots" :key="d.date" :class="{ last: d.last }">
      <circle :cx="d.x" :cy="d.y" :r="d.last ? 8 : 5" />
      <text v-if="d.showValue" class="value" :x="d.x" :y="d.y - 14">{{ num(d.kg) }}</text>
      <text v-if="d.showDate" class="date" :x="d.x" :y="CHART.height - 6">{{ short(d.date) }}</text>
    </g>
  </svg>
</template>

<style scoped>
.chart {
  display: block;
  width: 100%;
  height: auto;
}
line {
  stroke: var(--border-strong);
}
polyline {
  fill: none;
  stroke: var(--muted-foreground);
  stroke-width: 3;
  stroke-linejoin: round;
}
circle {
  fill: var(--muted-foreground);
}
text {
  fill: var(--muted-foreground);
  font-size: 14px;
}
.value,
.date {
  text-anchor: middle;
}
.last circle {
  fill: var(--foreground);
}
.last .value {
  fill: var(--foreground);
  font-weight: 700;
}
</style>
