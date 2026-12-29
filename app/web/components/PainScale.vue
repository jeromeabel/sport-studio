<script setup lang="ts">
import { computed } from "vue";
import { PAIN_WORDS, painBand } from "../../domain/pain";
import { useSignalPrefs } from "../composables/useSignals";

/**
 * Douleur de 0 à 10 (lot 28) : une barre coupée aux cinq mots de la HAS. On touche ou on glisse ; la
 * zone touchée s'épaissit et son mot s'allume. Rien n'est choisi d'avance.
 */
const model = defineModel<number | null>({ default: null });
const props = withDefaults(
  defineProps<{
    label?: string;
    /** Dit à la place du chiffre quand il n'y en a pas. */
    word?: string;
  }>(),
  { label: "Douleur, de 0 à 10", word: undefined },
);

/** Largeurs relatives : la place du mot d'abord, puis celle des valeurs. */
const ZONES = [
  { values: [0], grow: 13 },
  { values: [1, 2, 3], grow: 24 },
  { values: [4, 5], grow: 16 },
  { values: [6, 7], grow: 17 },
  { values: [8, 9, 10], grow: 26 },
].map((z, i) => ({ ...z, word: PAIN_WORDS[i]! }));

const band = computed(() => (model.value === null ? null : painBand(model.value)));
const title = computed(() => {
  if (band.value === null) return props.word ?? "Douleur";
  const word = PAIN_WORDS[band.value].toLowerCase();
  return band.value === 0 ? "Aucune douleur" : `Douleur ${word}`;
});

const { vibration } = useSignalPrefs();
function set(n: number): void {
  if (n === model.value) return;
  const crossed = band.value !== painBand(n);
  model.value = n;
  if (crossed && vibration.value) navigator.vibrate?.(10);
}

/** La valeur dont le centre est le plus proche du doigt. */
function nearest(bar: HTMLElement, x: number): number {
  const gaps = [...bar.querySelectorAll<HTMLElement>("[role=radio]")].map((el) => {
    const box = el.getBoundingClientRect();
    return Math.abs(box.left + box.width / 2 - x);
  });
  return gaps.indexOf(Math.min(...gaps));
}
let dragging = false;
function onDown(e: PointerEvent): void {
  if (e.button !== 0) return;
  const bar = e.currentTarget as HTMLElement;
  dragging = true;
  bar.setPointerCapture?.(e.pointerId);
  set(nearest(bar, e.clientX));
}
function onMove(e: PointerEvent): void {
  if (dragging) set(nearest(e.currentTarget as HTMLElement, e.clientX));
}

/** Pas d'une touche fléchée du clavier ; 0 pour une autre touche. */
const keyStep = (key: string): number =>
  /^Arrow(Right|Up)$/.test(key) ? 1 : /^Arrow(Left|Down)$/.test(key) ? -1 : 0;
function onKey(e: KeyboardEvent): void {
  const step = keyStep(e.key);
  if (!step && e.key !== "Home" && e.key !== "End") return;
  const to = step ? (model.value ?? 0) + step : e.key === "Home" ? 0 : 10;
  e.preventDefault();
  const n = Math.min(10, Math.max(0, to));
  set(n);
  (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-value="${n}"]`)?.focus();
}
</script>

<template>
  <div class="flex flex-col">
    <div class="flex h-12 items-center justify-between gap-3">
      <p class="text-lg font-bold tabular-nums" data-testid="pain-word">
        {{ title }}<template v-if="model !== null">&nbsp;{{ model }}</template>
      </p>
      <button
        v-if="model !== null"
        type="button"
        class="-mr-2 min-h-12 px-2 text-[0.9375rem] text-muted-foreground"
        data-testid="pain-clear"
        @click="model = null"
      >
        Retirer
      </button>
      <span v-else class="text-[0.9375rem] text-muted-foreground">Touche la barre</span>
    </div>
    <div
      role="radiogroup"
      :aria-label="label"
      class="flex h-14 cursor-pointer touch-none gap-1 select-none"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="dragging = false"
      @pointercancel="dragging = false"
      @keydown="onKey"
    >
      <div
        v-for="(z, i) in ZONES"
        :key="z.word"
        class="relative flex min-w-0 basis-0"
        :style="{ flexGrow: z.grow }"
      >
        <span
          class="absolute inset-x-0 top-1/2 flex -translate-y-1/2 overflow-hidden transition-[height] duration-100"
          :class="[
            band === i ? 'h-6' : 'h-2.5',
            i === 0 ? 'rounded-l-md' : '',
            i === ZONES.length - 1 ? 'rounded-r-md' : '',
          ]"
          aria-hidden="true"
        >
          <i
            v-for="n in z.values"
            :key="n"
            class="flex-1"
            :class="model !== null && n <= model ? 'bg-foreground' : 'bg-foreground/20'"
          />
        </span>
        <button
          v-for="n in z.values"
          :key="n"
          type="button"
          role="radio"
          class="relative flex h-full min-w-0 flex-1 items-center justify-center rounded-md"
          :aria-checked="model === n"
          :aria-label="`Douleur ${n} sur 10`"
          :tabindex="n === (model ?? 0) ? 0 : -1"
          :data-value="n"
          :data-testid="`pain-${n}`"
          @click="set(n)"
        >
          <span
            v-if="model === n"
            class="flex size-10 shrink-0 items-center justify-center rounded-full bg-foreground text-[1.0625rem] font-bold text-background tabular-nums ring-3 ring-background"
            aria-hidden="true"
            >{{ n }}</span
          >
        </button>
      </div>
    </div>
    <div class="flex gap-1 text-[0.8125rem] leading-5" aria-hidden="true">
      <span
        v-for="(z, i) in ZONES"
        :key="z.word"
        class="flex min-w-0 basis-0 whitespace-nowrap"
        :class="[
          band === i ? 'font-bold text-foreground' : 'text-muted-foreground',
          i === 0 ? 'justify-start' : i === ZONES.length - 1 ? 'justify-end' : 'justify-center',
        ]"
        :style="{ flexGrow: z.grow }"
        >{{ z.word }}</span
      >
    </div>
  </div>
</template>
