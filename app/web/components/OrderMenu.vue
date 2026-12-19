<script setup lang="ts">
import { ArrowDownWideNarrow, Check } from "@lucide/vue";
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { SEANCE_ORDERS, type SeanceOrder } from "../../domain/hub";

/** Bouton rond « Trier » de la page Séances et son menu ; un tap choisit et ferme. */
const order = defineModel<SeanceOrder>({ required: true });
</script>

<template>
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger
      aria-label="Trier les séances"
      data-testid="order-button"
      class="hover-tint flex size-12 shrink-0 items-center justify-center rounded-full border border-border-strong"
    >
      <ArrowDownWideNarrow class="size-5" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        :side-offset="6"
        data-testid="order-menu"
        class="z-50 min-w-56 rounded-2xl bg-surface-2 p-1 shadow-lg"
      >
        <DropdownMenuRadioGroup
          :model-value="order"
          @update:model-value="order = $event as SeanceOrder"
        >
          <DropdownMenuRadioItem
            v-for="o in SEANCE_ORDERS"
            :key="o.id"
            :value="o.id"
            :data-testid="`order-${o.id}`"
            class="hover-tint flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-xl px-4 font-semibold"
          >
            {{ o.label }}
            <DropdownMenuItemIndicator>
              <Check class="size-5" aria-hidden="true" />
            </DropdownMenuItemIndicator>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
