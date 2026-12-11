<script setup lang="ts">
defineProps<{ title: string }>();
</script>

<template>
  <header
    class="mx-auto w-full max-w-5xl shrink-0 px-4 pt-4 pb-2 sm:px-6 sm:pt-5"
  >
    <h1 class="font-title text-highlighted text-3xl font-extrabold">
      {{ title }}
    </h1>
  </header>
</template>
