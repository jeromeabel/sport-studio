<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { Ellipsis } from "@lucide/vue";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProgrammeDrafts, type ProgrammeEntry } from "../../programme-drafts";
import { useSeanceDrafts } from "../../seance-drafts";
import { DOTS, MENU, MENU_ITEM } from "../desk/ui";

/** Suite et suppression du programme. */
const props = defineProps<{ entry: ProgrammeEntry }>();
const drafts = useProgrammeDrafts();
const messages = useSeanceDrafts();
const router = useRouter();
const open = ref(false);
const asking = ref(false);
const busy = ref(false);
const refused = ref<string | null>(null);

function next(): void {
  open.value = false;
  drafts.creating = { from: props.entry.slug };
}
function ask(): void {
  open.value = false;
  refused.value = null;
  asking.value = true;
}
async function remove(): Promise<void> {
  if (busy.value) return;
  const { slug, draft } = props.entry;
  busy.value = true;
  refused.value = await drafts.remove(slug);
  busy.value = false;
  if (refused.value) return;
  asking.value = false;
  messages.notify(`« ${draft.name} » : supprimé.`);
  void router.replace({ name: "studio-programme-current" });
}
</script>

<template>
  <PopoverRoot v-model:open="open">
    <PopoverTrigger :class="DOTS" aria-label="Réglages du programme" data-testid="programme-menu">
      <Ellipsis class="size-5" aria-hidden="true" />
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent align="end" :side-offset="4" :class="MENU" aria-label="Réglages du programme">
        <button type="button" :class="MENU_ITEM" data-testid="next" @click="next">
          Préparer la suite
        </button>
        <button type="button" :class="MENU_ITEM" data-testid="delete" @click="ask">
          Supprimer
        </button>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
  <Dialog v-model:open="asking">
    <DialogContent data-testid="delete-dialog">
      <DialogTitle class="pr-10">
        {{ refused ? "Impossible de supprimer" : `Supprimer « ${entry.draft.name} » ?` }}
      </DialogTitle>
      <DialogDescription :role="refused ? 'alert' : undefined">
        {{ refused ?? "La note est effacée de l'ordinateur. Les séances restent." }}
      </DialogDescription>
      <DialogFooter>
        <Button variant="outline" size="lg" @click="asking = false">
          {{ refused ? "Fermer" : "Garder" }}
        </Button>
        <Button v-if="!refused" size="lg" data-testid="delete-yes" @click="remove">
          Supprimer
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
