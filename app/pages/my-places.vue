<script setup lang="ts">
import AppPageHeader from "~/components/common/AppPageHeader.vue";
import AppEmptyState from "~/components/common/AppEmptyState.vue";

definePageMeta({ layout: "explore", middleware: "signed-in" });
</script>

<template>
  <div class="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 sm:px-6">
    <AppPageHeader title="My places" />
    <AppEmptyState
      title="Saved and visited places are not available yet"
      icon="i-lucide-bookmark"
      action-label="Discover walking areas"
      @action="navigateTo('/')"
    />
  </div>
</template>
