<script setup lang="ts">
import type { GeocodeResult } from "#shared/types/geo";
import type { LocationFilters } from "#shared/types/locations";
const { mode } = defineProps<{ mode: "map" | "list" }>();
const filters = defineModel<LocationFilters>({ required: true });
const locating = ref(false);
const locationError = ref("");
const radius = ref(10);
const hasOrigin = computed(
  () => filters.value.lat !== undefined && filters.value.lng !== undefined,
);
function setArea(result: GeocodeResult) {
  filters.value = {
    ...filters.value,
    lat: result.latitude,
    lng: result.longitude,
    ...(mode === "map"
      ? { radiusKm: filters.value.radiusKm ?? radius.value }
      : {}),
  };
}
function clearNearby() {
  const { lat, lng, radiusKm, ...rest } = filters.value;
  filters.value = rest;
}
async function useNearby() {
  locationError.value = "";
  locating.value = true;
  try {
    const position = await new Promise<GeolocationPosition>(
      (resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error("Unavailable"));
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          timeout: 10000,
          maximumAge: 60000,
        });
      },
    );
    filters.value = {
      ...filters.value,
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      ...(mode === "map"
        ? { radiusKm: filters.value.radiusKm ?? radius.value }
        : {}),
    };
  } catch {
    locationError.value =
      "Could not get your location. Allow location access or search for an area instead.";
  } finally {
    locating.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <UFormField
      :label="mode === 'map' ? 'Search near an area' : 'Sort from an area'"
    >
      <AppAddressSearch class="w-full" @selected="setArea" />
    </UFormField>
    <UFormField v-if="mode === 'map'" label="Within">
      <USelect
        :model-value="filters.radiusKm ?? radius"
        :items="
          [1, 5, 10, 25, 50, 100].map((value) => ({
            label: `${value} km`,
            value,
          }))
        "
        class="w-full"
        :ui="{ base: 'text-base' }"
        @update:model-value="
          radius = $event;
          if (hasOrigin) filters = { ...filters, radiusKm: $event };
        "
      />
    </UFormField>
    <div class="flex flex-wrap gap-2">
      <UButton
        :label="mode === 'map' ? 'Near me' : 'Nearest to me'"
        icon="i-lucide-locate"
        :loading="locating"
        @click="useNearby"
      />
      <UButton
        v-if="hasOrigin"
        :label="mode === 'map' ? 'Clear distance' : 'Reset sort'"
        variant="soft"
        @click="clearNearby"
      />
    </div>
    <p v-if="hasOrigin" role="status" class="text-muted text-sm">
      {{
        mode === "list"
          ? "Nearest first from"
          : filters.radiusKm
            ? `Within ${filters.radiusKm} km of`
            : "Reference point:"
      }}
      {{ filters.lat?.toFixed(3) }}, {{ filters.lng?.toFixed(3) }}.
    </p>
    <UAlert v-if="locationError" :title="locationError" color="warning" />
  </div>
</template>
