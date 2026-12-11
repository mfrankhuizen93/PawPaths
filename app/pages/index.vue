<script setup lang="ts">
import { searchQueryKeys } from "#shared/utils/location-search";
import LocationDiscover from "~/components/location/LocationDiscover.vue";

definePageMeta({
  title: "Discover",
  middleware: (to) => {
    if (to.query.profile === "true" || to.query.verified === "true") {
      const query = { ...to.query };
      delete query.profile;
      return navigateTo({ path: "/profile", query }, { replace: true });
    }
    if (!to.query.location && searchQueryKeys.some((key) => key in to.query)) {
      return navigateTo(
        { path: "/search", query: to.query, hash: to.hash },
        { replace: true },
      );
    }
  },
});
const route = useRoute();
</script>

<template>
  <LazyLocationExplorer v-if="route.query.location" />
  <LocationDiscover v-else />
</template>
