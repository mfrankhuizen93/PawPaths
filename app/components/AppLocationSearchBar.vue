<script setup lang="ts">
const route = useRoute();
const router = useRouter();
const onSearch = computed(() => route.path === "/search");
const term = ref("");
watch(
  () => [route.path, route.query.q] as const,
  ([path, q]) => {
    const value = path === "/search" && typeof q === "string" ? q : "";
    if (term.value.trim() !== value || path !== "/search") term.value = value;
  },
  { immediate: true },
);

function update(value: string) {
  term.value = value;
  if (onSearch.value) submit();
}

function submit() {
  const query = onSearch.value ? { ...route.query } : { mode: "list" };
  const target = {
    path: "/search",
    query: { ...query, q: term.value.trim() || undefined },
  };
  return onSearch.value ? router.replace(target) : router.push(target);
}
</script>

<template>
  <header class="border-default bg-default shrink-0 border-b">
    <form
      role="search"
      class="mx-auto flex w-full max-w-5xl items-center gap-2 px-4 py-2 sm:px-6"
      @submit.prevent="submit"
    >
      <UInput
        :model-value="term"
        type="search"
        maxlength="200"
        size="xl"
        icon="i-lucide-search"
        aria-label="Search walking areas by name or city"
        placeholder="Search by name or city"
        class="min-w-0 flex-1"
        :ui="{ base: 'text-base' }"
        @update:model-value="update(String($event))"
      />
      <UButton type="submit" label="Search" size="xl" />
    </form>
  </header>
</template>
