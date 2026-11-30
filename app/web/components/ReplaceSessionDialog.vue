<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

defineProps<{ title: string | null }>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
</script>

<template>
  <Dialog :open="title !== null" @update:open="(o) => !o && emit('cancel')">
    <DialogContent data-testid="replace-session">
      <DialogTitle>« {{ title }} » sera arrêtée.</DialogTitle>
      <DialogDescription>Ce qui est fait est gardé.</DialogDescription>
      <div class="flex flex-col gap-3">
        <Button size="xl" variant="outline" data-testid="confirm-replace" @click="emit('confirm')">
          Arrêter et commencer
        </Button>
        <Button size="xl" variant="secondary" @click="emit('cancel')">Garder</Button>
      </div>
    </DialogContent>
  </Dialog>
</template>
