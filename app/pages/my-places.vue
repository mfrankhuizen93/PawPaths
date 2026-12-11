<script setup lang="ts">
import AppEmptyState from "~/components/common/AppEmptyState.vue";

definePageMeta({ middleware: "signed-in", title: "My places" });
</script>

<template>
  <div class="mx-auto grid w-full max-w-5xl gap-6 px-4 pt-2 pb-6 sm:px-6">
    <AppEmptyState
      title="Saved and visited places are not available yet"
      icon="i-lucide-bookmark"
      action-label="Discover walking areas"
      @action="navigateTo('/')"
    />
  </div>
</template>
