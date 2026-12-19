<script setup lang="ts">
import type { GeocodeResult } from "#shared/types/geo";
import type { LocationCoordinates } from "#shared/utils/location-coordinates";
import { travelModeOptions, type TravelMode } from "#shared/utils/travel-mode";

const props = defineProps<{
  mode: TravelMode;
  origin?: string;
  enabled: boolean;
  applied?: boolean;
}>();
const emit = defineEmits<{
  select: [origin: LocationCoordinates & { label: string }];
  clear: [];
}>();
const open = ref(false);
const locating = ref(false);
const error = ref("");
const modeLabel = computed(
  () => travelModeOptions.find(({ value }) => value === props.mode)?.label,
);
function selectPlace(result: GeocodeResult) {
  if (!props.enabled) return;
  emit("select", {
    latitude: result.latitude,
    longitude: result.longitude,
    label: result.label,
  });
  open.value = false;
}
function useCurrentLocation() {
  error.value = "";
  if (!navigator.geolocation) {
    error.value = "Location access is unavailable. Search for a place instead.";
    return;
  }
  locating.value = true;
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      locating.value = false;
      if (!open.value) return;
      emit("select", {
        latitude: coords.latitude,
        longitude: coords.longitude,
        label: "My location",
      });
      open.value = false;
    },
    () => {
      locating.value = false;
      error.value =
        "Could not access your location. Search for a place instead.";
    },
    { timeout: 8000, maximumAge: 60000 },
  );
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <UButton
      icon="i-lucide-timer"
      :label="
        applied
          ? 'Fastest to reach'
          : origin
            ? 'Change starting point'
            : 'Sort by travel time'
      "
      variant="soft"
      color="neutral"
      @click="open = true"
    />
    <span v-if="origin" class="text-muted text-sm break-words"
      >{{ modeLabel }} · {{ origin }}</span
    >
    <UButton
      v-if="origin"
      label="Clear sort"
      variant="link"
      color="neutral"
      @click="emit('clear')"
    />
    <p v-if="origin" class="text-muted basis-full text-xs">
      Estimates without live traffic. ©
      <a href="https://openrouteservice.org/">openrouteservice.org by HeiGIT</a>
      | Map data ©
      <a href="https://www.openstreetmap.org/copyright"
        >OpenStreetMap contributors</a
      >
    </p>
  </div>
  <UDrawer
    v-model:open="open"
    title="Fastest to reach"
    description="Choose where your trip starts."
    direction="bottom"
    :ui="{
      content: 'max-h-[90dvh]',
      body: 'overflow-y-auto',
      container: 'mx-auto w-full max-w-3xl',
    }"
  >
    <template #body>
      <div v-if="enabled" class="flex flex-col gap-3">
        <p class="text-muted text-sm">
          Travel mode: {{ modeLabel }}. You can change this in your profile.
          Times are estimates from OpenRouteService and do not include live
          traffic. An approximate starting point is sent to OpenRouteService to
          calculate them.
        </p>
        <AppAddressSearch
          placeholder="Search for a starting place"
          @selected="selectPlace"
        />
        <UButton
          icon="i-lucide-locate-fixed"
          variant="soft"
          label="Use my current location"
          :loading="locating"
          @click="useCurrentLocation"
        />
        <p v-if="error" role="alert" class="text-error text-sm">{{ error }}</p>
      </div>
      <p v-else class="text-muted text-sm">
        Travel time estimates are not available in this environment.
      </p>
    </template>
  </UDrawer>
</template>
