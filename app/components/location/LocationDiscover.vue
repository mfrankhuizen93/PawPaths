<script setup lang="ts">
import type { LocationsResponse } from "#shared/types/locations";
import AppPageHeader from "~/components/common/AppPageHeader.vue";
import AppEmptyState from "~/components/common/AppEmptyState.vue";
import LocationSearchCard from "./LocationSearchCard.vue";

const term = ref("");
const { data, status, error, refresh } = await useLazyFetch<LocationsResponse>(
  "/api/locations",
  { key: "discover-locations", query: { limit: 12 } },
);

function search() {
  const q = term.value.trim();
  return navigateTo({
    path: "/search",
    query: { mode: "list", ...(q ? { q } : {}) },
  });
}
</script>

<template>
  <div class="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 sm:px-6 sm:py-10">
    <AppPageHeader title="Discover" />
    <form
      role="search"
      class="flex items-center gap-2"
      @submit.prevent="search"
    >
      <UInput
        v-model="term"
        type="search"
        size="xl"
        icon="i-lucide-search"
        aria-label="Search walking areas by name or city"
        placeholder="Search by name or city"
        class="min-w-0 flex-1"
      />
      <UButton type="submit" label="Search" size="xl" />
    </form>
    <div
      v-if="status === 'pending' || status === 'idle'"
      role="status"
      aria-label="Loading walking areas"
      class="navigation-skeleton grid gap-5 sm:grid-cols-2"
    >
      <USkeleton v-for="n in 4" :key="n" class="h-72 rounded-xl" />
    </div>
    <AppEmptyState
      v-else-if="error"
      title="Could not load walking areas"
      action-label="Retry"
      @action="refresh()"
    />
    <div v-else-if="data?.items.length" class="grid gap-5 sm:grid-cols-2">
      <LocationSearchCard
        v-for="location in data.items"
        :key="location.id"
        :location="location"
        featured
      />
    </div>
    <AppEmptyState
      v-else
      title="No walking areas available"
      icon="i-lucide-trees"
    />
  </div>
</template>
