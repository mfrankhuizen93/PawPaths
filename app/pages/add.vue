<script lang="ts" setup>
import LocationAddForm from "~/components/location/LocationAddForm.vue";

definePageMeta({ middleware: "signed-in", title: "Add a location" });
</script>

<template>
  <div
    class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-2 pb-8 sm:px-6"
  >
    <p class="text-muted text-sm">
      New places are reviewed by maintainers before they appear on the map.
    </p>

    <LocationAddForm :contained="false" />
  </div>
</template>
