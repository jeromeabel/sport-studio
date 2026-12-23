<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import { formatDose } from "../../../domain/dose-view";
import { carryNotFinished, type CarryPlan } from "../../../domain/programme-edit";
import { carry, carryPlan } from "../api";
import { programmePath, studioClock } from "../programme";
import { seancePath } from "../seance";
import { useStudioStore } from "../store";

/**
 * « Reporter les niveaux » du programme `slug` dans les séances : aperçu avant / après et
 * programmes affectés, puis confirmation. Refusé tant que le programme n'est pas terminé, ou
 * quand l'appelant le bloque (`blocked`). « Pas terminé » se voit d'emblée, sans requête ; le
 * reste du plan est demandé au serveur à chaque ouverture, jamais avant : une liste de
 * programmes ne fait pas un GET par ligne à chaque nouvel état.
 */
const props = defineProps<{
  slug: string;
  /** Raison de bloquer le report côté appelant (ex. formulaire non enregistré). */
  blocked?: string | null;
}>();

const store = useStudioStore();
const plan = ref<CarryPlan | null>(null);
const loadError = ref<string | null>(null);
const open = ref(false);
const busy = ref(false);
const message = ref<string | null>(null);
const errors = ref<string[]>([]);

let seq = 0;
async function fetchPlan(): Promise<void> {
  const id = ++seq;
  plan.value = null;
  loadError.value = null;
  const res = await carryPlan(props.slug);
  if (id !== seq) return;
  if (res.ok) plan.value = res.data;
  else loadError.value = res.error;
}

function toggle(): void {
  open.value = !open.value;
  if (open.value) void fetchPlan();
  else seq++; // une réponse en route après fermeture est ignorée
}

const programme = computed(() => store.state?.studio.programmes.find((p) => p.slug === props.slug));
/** Même règle que le serveur, calculée ici : le bouton est grisé avant tout GET. */
const notFinished = computed(() =>
  programme.value ? carryNotFinished(programme.value, studioClock.today()) : null,
);
const disabledReason = computed(() => props.blocked || notFinished.value || null);

// Bloqué (formulaire modifié, programme pas terminé), autre programme, ou note du programme
// changée (écriture, édition ailleurs) : l'aperçu ouvert serait périmé, il se referme sans
// nouvelle requête ; la prochaine ouverture recalcule.
// Sources séparées : chacune comparée par valeur (un tableau neuf déclencherait à chaque état).
watch(
  [
    () => props.slug,
    () => disabledReason.value !== null,
    () => store.version(programmePath(props.slug)),
  ],
  () => {
    open.value = false;
    seq++;
  },
);

const reason = computed(() => {
  if (disabledReason.value) return disabledReason.value;
  if (!open.value) return null;
  if (loadError.value) return loadError.value;
  if (!plan.value) return "calcul…";
  if (!plan.value.allowed) return plan.value.reason;
  if (plan.value.updates.length === 0) return "aucun niveau à reporter";
  return null;
});
const updates = computed(() => (plan.value?.allowed ? plan.value.updates : []));
const affected = computed(() => (plan.value?.allowed ? plan.value.affected : []));

const seanceTitle = (slug: string) =>
  store.state?.studio.seances.find((s) => s.slug === slug)?.title ?? "Séance supprimée";
const programmeTitle = (slug: string) =>
  store.state?.studio.programmes.find((p) => p.slug === slug)?.name ?? "Programme supprimé";
const stepLabel = (seance: string, step: string) =>
  store.state?.studio.seances
    .find((s) => s.slug === seance)
    ?.phases.flatMap((p) => p.steps)
    .find((s) => s.id === step)?.label ?? "Exercice supprimé";

async function confirm(): Promise<void> {
  const seances = [...new Set(updates.value.map((u) => u.seance))];
  if (
    !window.confirm(
      `Écrire les niveaux finaux dans : ${seances.map(seanceTitle).join(", ")} ? Le programme n'est pas modifié.`,
    )
  ) {
    return;
  }
  message.value = null;
  errors.value = [];
  const bases = Object.fromEntries(
    seances.map((s) => [seancePath(s), store.version(seancePath(s)) ?? ""]),
  );
  busy.value = true;
  const res = await carry(props.slug, bases);
  busy.value = false;
  if (!res.ok) {
    errors.value = res.errors ?? [];
    message.value = errors.value.length ? "Report refusé :" : res.error;
    if (res.status === 409) void store.load();
    return;
  }
  store.apply(res.data);
  open.value = false;
  message.value = "Niveaux reportés dans les séances.";
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        size="lg"
        variant="outline"
        :disabled="disabledReason !== null || busy"
        :aria-expanded="open"
        data-action="carry"
        @click="toggle"
      >
        Reporter les niveaux dans les séances
      </Button>
      <span v-if="reason" class="text-sm text-muted-foreground" data-testid="carry-reason">
        {{ reason }}
      </span>
    </div>
    <div
      v-if="open && reason === null"
      class="flex flex-col gap-2 border border-border p-3"
      data-testid="carry-preview"
    >
      <p class="text-sm">Doses des dernières semaines écrites dans les séances (avant → après) :</p>
      <table class="text-sm">
        <tbody>
          <tr v-for="u in updates" :key="`${u.seance}/${u.step}`">
            <td class="pr-3">{{ seanceTitle(u.seance) }} · {{ stepLabel(u.seance, u.step) }}</td>
            <td class="pr-3">{{ u.before ? formatDose(u.before) : "sans dose" }}</td>
            <td>→ {{ formatDose(u.after) }}</td>
          </tr>
        </tbody>
      </table>
      <p class="text-sm">
        {{
          affected.length
            ? `Autres programmes dont les doses changeraient : ${affected.map(programmeTitle).join(", ")}`
            : "Aucun autre programme affecté."
        }}
      </p>
      <Button
        type="button"
        size="lg"
        class="self-start"
        :disabled="busy"
        data-action="carry-confirm"
        @click="confirm"
      >
        Écrire dans les séances
      </Button>
    </div>
    <div v-if="message" :role="errors.length ? 'alert' : 'status'" class="text-sm">
      <p>{{ message }}</p>
      <ul v-if="errors.length" class="list-disc pl-5">
        <li v-for="e in errors" :key="e">{{ e }}</li>
      </ul>
    </div>
  </div>
</template>
