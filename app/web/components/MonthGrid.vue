<script setup lang="ts">
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { MARK_TEXT } from "@/components/DayDot.vue";
import type { CalMonth, CalMonthDay, MarkSubject } from "../../domain/calendar";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { DAYS } from "../../domain/schema";
import { dayOf } from "../../domain/week";
import { activityIcon, seanceDotIcon } from "../lib/seance-icons";

/**
 * Un mois en tuiles (lot 21) : titre à gauche, ‹ › à droite, une tuile par jour. Tenu = tuile
 * inversée, aujourd'hui = contour épais, pas ce jour-là = contour tireté, jour voisin = atténué ;
 * un test prévu ajoute un point en coin (à l'encre de la tuile quand elle est inversée). Les tuiles ne portent aucun signe : la vue décide de
 * ce qu'ouvre un jour (`open`) et où vit le mois (`month`).
 */
defineProps<{ month: CalMonth }>();
const emit = defineEmits<{ open: [date: string]; month: [m: string] }>();

const iconOf = (s: MarkSubject | null) =>
  !s ? null : s.kind === "seance" ? seanceDotIcon(s.type) : activityIcon(s.activity);

const monthOf = (date: string) => MONTHS_FR[Number(date.slice(5, 7)) - 1] ?? "";

/** « Jeudi 26 novembre, fait » (+ « , aujourd'hui », « , test prévu »). */
const cellLabel = (d: CalMonthDay) =>
  `${DAY_NAMES[dayOf(d.date)]} ${d.num} ${monthOf(d.date)}, ${MARK_TEXT[d.mark]}${
    d.isToday ? ", aujourd'hui" : ""
  }${d.test ? ", test prévu" : ""}`;

function show(m: string | null): void {
  if (m) emit("month", m);
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- Titre du mois à gauche, ‹ › groupés à droite en icônes discrètes (48 px). -->
    <div class="flex items-center gap-1">
      <h2
        data-testid="cal-month"
        :data-month="month.month"
        class="min-w-0 flex-1 truncate text-xl font-semibold"
        aria-live="polite"
      >
        {{ month.label }}
      </h2>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-12 shrink-0"
        data-testid="month-prev"
        aria-label="Mois précédent"
        :disabled="!month.prev"
        @click="show(month.prev)"
      >
        <ChevronLeft class="size-6" aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-12 shrink-0"
        data-testid="month-next"
        aria-label="Mois suivant"
        :disabled="!month.next"
        @click="show(month.next)"
      >
        <ChevronRight class="size-6" aria-hidden="true" />
      </Button>
    </div>

    <div class="flex flex-col gap-0.5">
      <div
        class="grid grid-cols-7 gap-0.5 pb-1 text-center text-xs text-muted-foreground uppercase"
        aria-hidden="true"
      >
        <span v-for="d in DAYS" :key="d">{{ d }}</span>
      </div>
      <ul
        v-for="w in month.weeks"
        :key="w.monday"
        data-testid="cal-week"
        class="grid grid-cols-7 gap-0.5"
      >
        <li v-for="d in w.days" :key="d.date">
          <button
            type="button"
            :data-testid="`cal-${d.date}`"
            :data-outside="d.outside || undefined"
            :aria-current="d.isToday ? 'date' : undefined"
            :aria-label="cellLabel(d)"
            :data-mark="d.mark"
            class="relative flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-2 py-1 text-base leading-6 font-semibold transition-colors duration-(--duration-state)"
            :class="[
              d.mark === 'done' ? 'bg-select text-select-foreground' : 'hover-tint',
              d.mark !== 'done' && (d.outside ? 'text-muted-foreground' : 'bg-surface'),
              d.mark === 'done' && d.outside && 'opacity-70',
              d.isToday
                ? d.mark === 'done'
                  ? 'border-accent'
                  : 'border-foreground'
                : d.mark === 'dropped'
                  ? 'border-dashed border-border-strong'
                  : 'border-transparent',
            ]"
            @click="emit('open', d.date)"
          >
            <span>{{ d.num }}</span>
            <component
              :is="iconOf(d.subject)"
              v-if="iconOf(d.subject) && d.mark !== 'none'"
              class="size-4"
              aria-hidden="true"
            />
            <span
              v-if="d.test"
              data-test-dot
              class="absolute top-1.5 right-1.5 size-1.5 rounded-full"
              :class="d.mark === 'done' ? 'bg-select-foreground' : 'bg-accent'"
              aria-hidden="true"
            />
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
