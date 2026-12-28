<script setup lang="ts">
import { computed, ref } from "vue";
import { readKm, SEP, type ParcoursList } from "../../domain/parcours";
import RouteTile from "./RouteTile.vue";
import StatusPill from "./StatusPill.vue";

/** Distance d'un footing : un parcours connu, ou une autre distance tapée. L'un remplace l'autre. */
const props = defineProps<{
  list?: ParcoursList | undefined;
  km?: number | undefined;
  route?: string | undefined;
  /** Rien n'est encore noté : le parcours par défaut est déjà choisi. */
  fresh?: boolean | undefined;
}>();
const routes = computed(() => props.list?.parcours ?? []);
const known = (id: string | undefined) => routes.value.find((r) => r.id === id);
const chosen = ref(known(props.fresh ? props.list?.defaut : props.route)?.id);
const other = ref(
  !chosen.value && props.km !== undefined ? String(props.km).replace(".", ",") : "",
);
const invalid = computed(() => readKm(other.value) === undefined);

function toggle(id: string): void {
  chosen.value = chosen.value === id ? undefined : id;
  other.value = "";
}
function onOther(e: Event): void {
  other.value = (e.target as HTMLInputElement).value;
  if (other.value.trim()) chosen.value = undefined;
}
/** `null` : ce qui est tapé n'est pas une distance. */
function read(): { distanceKm: number | null; parcours?: string } | null {
  const r = known(chosen.value);
  // Un footing déjà noté garde sa distance, même si le parcours a été corrigé depuis.
  if (r) return { distanceKm: r.id === props.route ? (props.km ?? r.km) : r.km, parcours: r.id };
  const km = readKm(other.value);
  return km === undefined ? null : { distanceKm: km };
}
defineExpose({ read });
</script>

<template>
  <div class="flex flex-col gap-2">
    <div v-if="routes.length" class="grid grid-cols-3 gap-2" role="group" aria-label="Parcours">
      <RouteTile
        v-for="r in routes"
        :key="r.id"
        :parcours="r"
        :on="r.id === chosen"
        @toggle="toggle(r.id)"
      />
    </div>
    <!-- Deux lignes gardées : choisir un parcours ne déplace rien. -->
    <p v-if="invalid" role="alert" class="min-h-10">
      <StatusPill kind="error">Distance en km, par exemple 7,15</StatusPill>
    </p>
    <p
      v-else
      class="line-clamp-2 min-h-10 text-sm text-muted-foreground"
      data-testid="route-places"
    >
      {{ known(chosen)?.passages.join(SEP) }}
    </p>
    <label class="flex min-h-12 items-center justify-between gap-3">
      <span class="text-base">{{ routes.length ? "Autre distance" : "Distance" }}</span>
      <span
        class="flex h-12 w-32 items-center gap-2 rounded-xl border border-border-strong bg-background px-3 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring"
      >
        <input
          :value="other"
          inputmode="decimal"
          autocomplete="off"
          data-testid="other-km"
          class="w-full min-w-0 bg-transparent text-base font-semibold outline-none!"
          :aria-invalid="invalid"
          @input="onOther"
        />
        <span class="text-muted-foreground">km</span>
      </span>
    </label>
  </div>
</template>
