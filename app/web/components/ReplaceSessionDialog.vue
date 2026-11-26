<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

defineProps<{ title: string | null; unsaved?: boolean }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <Dialog :open="title !== null" @update:open="(o) => !o && emit('cancel')">
    <DialogContent data-testid="replace-session">
      <DialogTitle v-if="unsaved"
        >La séance ({{ title }}) n'est pas enregistrée. L'abandonner ?</DialogTitle
      >
      <DialogTitle v-else>Une séance est en cours ({{ title }}). L'abandonner ?</DialogTitle>
      <DialogDescription>Rien ne sera enregistré pour celle-ci.</DialogDescription>
      <div class="flex flex-col gap-3">
        <Button size="xl" variant="outline" data-testid="confirm-replace" @click="emit('confirm')">
          Abandonner et commencer
        </Button>
        <Button size="xl" variant="secondary" @click="emit('cancel')">Garder</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
