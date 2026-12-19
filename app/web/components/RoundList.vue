<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { Check, Ellipsis, TriangleAlert } from "@lucide/vue";
import ExoThumb from "@/components/ExoThumb.vue";
import { Button } from "@/components/ui/button";
import { stepName, type PlanStep } from "../../domain/player";
import { stepTrack } from "../../domain/player-view";
import { workText, type RoundView } from "../../domain/rounds";

/**
 * Séance en tours, affichage « Liste » (lot 20) : tout l'écran est le panneau sombre. Le tour, le
 * temps qui reste, le chiffre, puis les exercices du tour ; celui en cours est plein, celui qui
 * vient pendant un repos est seulement entouré.
 */
const props = defineProps<{
  view: RoundView;
  /** « reste 31 min ». */
  left: string;
  /** Au-dessus du chiffre : « Repos », « En pause », le côté… */
  label: string;
  clock: string;
  dim: boolean;
  resting: boolean;
  /** Part restante du segment, pour l'anneau de la rangée en cours. */
  ring: number | null;
  caution: boolean;
}>();
defineEmits<{ menu: [] }>();

const track = computed(() => stepTrack(props.view.of, props.view.n - 1));
const at = computed(() => props.view.items.find((x) => x.state === "now")?.at);
const list = ref<HTMLElement | null>(null);
// L'exercice en cours reste visible quand la liste défile (petit écran, longs tours).
watch(
  at,
  async () => {
    await nextTick();
    list.value?.querySelector("[aria-current]")?.scrollIntoView?.({ block: "nearest" });
  },
  { immediate: true },
);
const image = (p: PlanStep) => p.exo?.postures[0]?.image;
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-testid="round-list">
    <div
      class="flex shrink-0 items-center gap-3 px-4 pt-[max(0.25rem,env(safe-area-inset-top))]"
      data-stable="entete"
    >
      <h1 class="text-lg font-bold tabular-nums" data-testid="where">
        Tour {{ view.n }} sur {{ view.of }}
      </h1>
      <p
        class="min-w-0 flex-1 truncate text-right text-base text-player-panel-muted-foreground tabular-nums"
        data-testid="rounds-left"
      >
        {{ left }}
      </p>
      <Button
        variant="ghost"
        class="-mr-2 size-12 shrink-0 p-0 hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
        aria-label="Menu de la séance"
        aria-haspopup="dialog"
        @click="$emit('menu')"
      >
        <Ellipsis class="size-6" aria-hidden="true" />
      </Button>
    </div>
    <ol class="flex shrink-0 gap-1 px-4" aria-hidden="true" data-testid="track">
      <li
        v-for="(cell, i) in track"
        :key="i"
        class="h-1.5 flex-1 rounded-full"
        :class="{
          'bg-player-panel-foreground': cell === 'done',
          'bg-timer-ring': cell === 'now',
          'bg-timer-ring-track': cell === 'todo',
        }"
        :data-state="cell"
      />
    </ol>

    <div class="shrink-0 px-4 py-3 text-center" data-stable="chiffre-zone">
      <p class="h-7 truncate text-lg font-semibold" data-testid="label">{{ label }}</p>
      <p
        role="timer"
        class="player-timer"
        :class="{ 'opacity-40': dim }"
        data-stable="chiffre"
        data-testid="timer"
      >
        {{ clock }}
      </p>
    </div>

    <p
      v-if="caution"
      class="player-caution flex w-full shrink-0 items-center justify-center gap-2 px-6 py-2 text-base font-semibold"
      data-testid="caution"
    >
      <TriangleAlert class="size-5 shrink-0 text-state-caution" aria-hidden="true" />
      <span>Passer à la moindre douleur</span>
    </p>

    <ol ref="list" class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
      <li
        v-for="x in view.items"
        :key="x.at"
        :aria-current="x.state === 'now' ? 'step' : undefined"
        :data-state="x.state"
        data-testid="round-item"
        class="flex shrink-0 items-center gap-3 rounded-2xl border-2 p-1.5 pr-4"
        :class="
          x.state !== 'now'
            ? 'border-transparent'
            : resting
              ? 'border-accent'
              : 'border-accent bg-accent text-accent-foreground'
        "
      >
        <ExoThumb
          :image="image(x.item)"
          :type="x.item.exo?.type"
          small
          :class="{ 'opacity-55': x.state === 'done' }"
        />
        <span
          class="line-clamp-2 min-w-0 flex-1 text-lg leading-tight"
          :class="{
            'font-bold': x.state === 'now',
            'text-player-panel-muted-foreground': x.state === 'done',
          }"
          :data-testid="x.state === 'now' ? 'name' : undefined"
          >{{ stepName(x.item) }}</span
        >
        <template v-if="x.state === 'done'">
          <span
            v-if="x.skipped"
            class="shrink-0 text-base text-player-panel-muted-foreground"
            data-testid="skipped"
            >passé</span
          >
          <Check v-else class="size-6 shrink-0" role="img" aria-label="fait" />
        </template>
        <svg
          v-else-if="x.state === 'now' && !resting && ring !== null"
          viewBox="0 0 36 36"
          class="size-8 shrink-0 -rotate-90"
          fill="none"
          stroke="currentColor"
          stroke-width="5"
          aria-hidden="true"
          data-testid="round-ring"
        >
          <circle cx="18" cy="18" r="15" opacity="0.25" />
          <circle
            cx="18"
            cy="18"
            r="15"
            pathLength="100"
            stroke-dasharray="100"
            :stroke-dashoffset="100 - Math.round(ring * 100)"
          />
        </svg>
        <span
          v-else
          class="shrink-0 text-base tabular-nums"
          :class="{ 'text-player-panel-muted-foreground': x.state === 'todo' }"
          >{{ workText(x.item) }}</span
        >
      </li>
    </ol>

    <div
      class="relative shrink-0 px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      data-testid="panel"
    >
      <slot />
    </div>
  </div>
</template>
