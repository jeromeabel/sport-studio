<script setup lang="ts">
import { computed, ref, watchEffect } from "vue";
import { useElementSize } from "@vueuse/core";
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from "@lucide/vue";
import { COLUMN_LIMITS, useColumns, type Side } from "../columns";

/** Trois colonnes du studio : choisir à gauche, modifier au centre, ce qu'il faut à droite. */
defineProps<{ leftLabel: string; rightLabel: string }>();

const cols = useColumns();
const root = ref<HTMLElement | null>(null);
const { width } = useElementSize(root);
watchEffect(() => {
  if (width.value > 0) cols.total = width.value;
});

const grid = computed(() => `${cols.fitted.left}px minmax(0, 1fr) ${cols.fitted.right}px`);
const overWidth = (side: Side) =>
  cols.isOver(side) && cols.shown(side)
    ? { width: `${Math.min(cols.prefs[side], cols.total - 80)}px` }
    : undefined;

let drag: { side: Side; x: number; width: number } | null = null;
function start(side: Side, e: PointerEvent): void {
  if (e.button !== 0) return;
  (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  drag = { side, x: e.clientX, width: cols.fitted[side] };
}
function move(e: PointerEvent): void {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  cols.resize(drag.side, drag.width + (drag.side === "left" ? dx : -dx));
}
const stop = () => (drag = null);

function key(side: Side, e: KeyboardEvent): void {
  const grow = side === "left" ? "ArrowRight" : "ArrowLeft";
  const shrink = side === "left" ? "ArrowLeft" : "ArrowRight";
  const now = cols.fitted[side];
  if (e.key === grow) cols.resize(side, now + 16);
  else if (e.key === shrink) cols.resize(side, now - 16);
  else if (e.key === "Home") cols.resize(side, COLUMN_LIMITS[side].min);
  else if (e.key === "End") cols.resize(side, COLUMN_LIMITS[side].max);
  else return;
  e.preventDefault();
}

const SIDES: Side[] = ["left", "right"];
const canDrag = (side: Side) => cols.shown(side) && !cols.isOver(side);
</script>

<template>
  <div
    ref="root"
    class="relative grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]"
    :style="{ gridTemplateColumns: grid }"
    data-testid="columns"
  >
    <template v-for="side in SIDES" :key="side">
      <main
        v-if="side === 'right'"
        class="col-start-2 row-start-1 min-w-0 overflow-hidden"
        data-column="centre"
      >
        <slot name="centre" />
      </main>
      <div
        class="relative row-start-1 min-w-0"
        :class="side === 'left' ? 'col-start-1' : 'col-start-3'"
        :data-column="side"
      >
        <aside
          :aria-label="side === 'left' ? leftLabel : rightLabel"
          class="absolute inset-y-0 flex flex-col bg-background"
          :class="[
            side === 'left' ? 'left-0 border-r' : 'right-0 border-l',
            overWidth(side) ? 'z-20 shadow-xl' : 'w-full',
            'border-border',
          ]"
          :style="overWidth(side)"
        >
          <button
            type="button"
            class="absolute top-1.5 z-10 grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-2"
            :class="side === 'left' ? 'left-0.5' : 'right-0.5'"
            :aria-expanded="cols.shown(side)"
            :aria-label="`${cols.shown(side) ? 'Masquer' : 'Montrer'} : ${side === 'left' ? leftLabel : rightLabel}`"
            :title="cols.shown(side) ? 'Masquer la colonne' : 'Montrer la colonne'"
            :data-toggle="side"
            @click="cols.toggle(side)"
          >
            <component
              :is="
                side === 'left'
                  ? cols.shown(side)
                    ? PanelLeftClose
                    : PanelLeftOpen
                  : cols.shown(side)
                    ? PanelRightClose
                    : PanelRightOpen
              "
              class="size-5"
              aria-hidden="true"
            />
          </button>
          <div v-show="cols.shown(side)" class="flex min-h-0 flex-1 flex-col">
            <slot :name="side" />
          </div>
        </aside>
        <div
          v-if="canDrag(side)"
          role="separator"
          tabindex="0"
          aria-orientation="vertical"
          :aria-label="`Largeur : ${side === 'left' ? leftLabel : rightLabel}`"
          :aria-valuenow="cols.fitted[side]"
          :aria-valuemin="COLUMN_LIMITS[side].min"
          :aria-valuemax="cols.maxOf(side)"
          :data-handle="side"
          class="group absolute inset-y-0 z-10 w-3 cursor-col-resize touch-none outline-none"
          :class="side === 'left' ? '-right-1.5' : '-left-1.5'"
          @pointerdown="start(side, $event)"
          @pointermove="move"
          @pointerup="stop"
          @pointercancel="stop"
          @dblclick="cols.reset(side)"
          @keydown="key(side, $event)"
        >
          <span
            class="mx-auto block h-full w-0.5 group-hover:bg-ring group-focus-visible:bg-ring"
            aria-hidden="true"
          />
        </div>
      </div>
    </template>
  </div>
</template>
