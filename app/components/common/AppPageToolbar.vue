<script setup lang="ts">
withDefaults(
  defineProps<{
    overlay?: boolean;
  }>(),
  {
    overlay: false,
  },
);
</script>

<template>
  <header
    :class="[
      'z-30 flex w-full items-center gap-2',
      overlay
        ? 'pointer-events-none absolute inset-x-0 top-0 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:p-5 sm:pt-[max(1.25rem,env(safe-area-inset-top))]'
        : 'mx-auto max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pt-[max(1.5rem,env(safe-area-inset-top))]',
    ]"
  >
    <div class="pointer-events-auto flex min-w-0 flex-1 items-center gap-2">
      <slot name="primary" />
    </div>

    <div class="pointer-events-auto flex shrink-0 items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
