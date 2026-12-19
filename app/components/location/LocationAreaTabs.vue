<script setup lang="ts">
import type {
  LocationCoordinatePoint,
  LocationListItem,
  LocationRoute,
} from "#shared/types/locations";
import { ref, watch } from "vue";
import { getWalkingRoutePath } from "#shared/utils/location-route";
import { isValidLocationCoordinates } from "#shared/utils/location-coordinates";
import AppTabs from "~/components/common/AppTabs.vue";
import AppEmptyState from "~/components/common/AppEmptyState.vue";
import AppMarkdownText from "~/components/common/AppMarkdownText.vue";
import AppPhotoLanes from "~/components/AppPhotoLanes.vue";

const props = defineProps<{
  location: LocationListItem;
  dutchLabels?: boolean;
  sharedRouteId?: string;
  markers: {
    id: string;
    label: string;
    kind: LocationCoordinatePoint["kind"];
    latitude?: number | null;
    longitude?: number | null;
  }[];
}>();
const tabs = computed(() => [
  {
    label: props.dutchLabels ? "Overzicht" : "Overview",
    slot: "overview",
    value: "overview",
  },
  { label: props.dutchLabels ? "Kaart" : "Map", slot: "map", value: "map" },
  { label: "Routes", slot: "routes", value: "routes" },
  { label: "Reviews", slot: "reviews", value: "reviews" },
]);
const activeTab = ref<string | number>(
  props.sharedRouteId ? "routes" : "overview",
);
const sharedRow = ref<HTMLElement | null>(null);
const sharedRouteMissing = computed(
  () =>
    !!props.sharedRouteId &&
    !props.location.routes?.some(({ id }) => id === props.sharedRouteId),
);
watch(
  () => [props.location.id, props.sharedRouteId],
  () => {
    activeTab.value = props.sharedRouteId ? "routes" : "overview";
  },
);
function setSharedRow(element: unknown) {
  sharedRow.value = element instanceof HTMLElement ? element : null;
}
watch(sharedRow, (row) => row?.scrollIntoView?.({ block: "nearest" }), {
  flush: "post",
});

const sharing = ref<string | null>(null);
const shareResult = ref<{ id: string; url?: string } | null>(null);
async function shareRoute(route: LocationRoute) {
  if (sharing.value !== null) return;
  const url = new URL(
    getWalkingRoutePath(props.location, route.id),
    window.location.origin,
  ).href;
  shareResult.value = null;
  sharing.value = route.id;
  try {
    try {
      if (navigator.share) {
        await navigator.share({ title: route.name, url });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      shareResult.value = { id: route.id };
    } catch {
      shareResult.value = { id: route.id, url };
    }
  } finally {
    sharing.value = null;
  }
}
const positions = computed(() =>
  props.markers.filter(isValidLocationCoordinates),
);
function isWebLink(value: string) {
  return URL.canParse(value) && /^https?:\/\//i.test(value);
}
</script>

<template>
  <AppTabs v-model="activeTab" :items="tabs" scroll-panel>
    <template #overview>
      <div class="grid grid-cols-1 gap-4 py-3">
        <img
          v-if="location.photos?.[0]?.url"
          :src="location.photos[0].url"
          :alt="location.photos[0].alt || location.name"
          class="h-48 w-full rounded-lg object-cover sm:h-72"
        />
        <p>
          {{
            location.averageRating == null
              ? "Unrated"
              : location.averageRating +
                " / 5 · " +
                location.ratingCount +
                " ratings"
          }}
        </p>
        <slot name="badges" />
        <AppMarkdownText
          v-if="location.description?.trim()"
          :content="location.description"
          class="wrap-anywhere"
        />
        <AppEmptyState v-else title="No description recorded" />
        <div v-if="location.photos?.length > 1" class="h-56">
          <AppPhotoLanes
            :location-name="location.name"
            :photos="location.photos"
          />
        </div>
        <div v-if="location.relatedUrls?.length" class="flex flex-wrap gap-2">
          <template v-for="link in location.relatedUrls" :key="link.url">
            <UButton
              v-if="isWebLink(link.url)"
              :to="link.url"
              target="_blank"
              rel="noopener noreferrer"
              variant="outline"
              :label="link.label || link.url"
            />
          </template>
        </div>
      </div>
    </template>
    <template #map>
      <div v-if="positions.length" class="grid gap-3 pt-3">
        <AppLocationPointPicker
          :latitude="positions[0]?.latitude"
          :longitude="positions[0]?.longitude"
          :markers="positions"
          readonly
        />
        <AppLocationPointList :markers="positions" readonly />
      </div>
      <AppEmptyState v-else title="No coordinates recorded" />
    </template>
    <template #routes>
      <p
        v-if="sharedRouteMissing"
        role="status"
        class="text-muted pt-3 text-sm"
      >
        {{
          dutchLabels
            ? "Deze gedeelde route is niet meer beschikbaar."
            : "This shared route is no longer available."
        }}
      </p>
      <ul v-if="location.routes?.length" class="grid gap-3 py-3">
        <li
          v-for="route in location.routes"
          :key="route.id"
          :ref="route.id === sharedRouteId ? setSharedRow : undefined"
          :aria-current="route.id === sharedRouteId ? 'true' : undefined"
          class="min-w-0 rounded-lg border p-3"
          :class="
            route.id === sharedRouteId
              ? 'border-primary bg-primary/5'
              : 'border-default'
          "
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <UButton
              v-if="isWebLink(route.url)"
              :to="route.url"
              target="_blank"
              rel="noopener noreferrer"
              :label="route.name"
              variant="link"
              class="max-w-full min-w-0 px-0 wrap-anywhere whitespace-normal"
            />
            <span v-else class="min-w-0 wrap-anywhere">{{ route.name }}</span>
            <UButton
              type="button"
              color="neutral"
              variant="outline"
              icon="i-lucide-share-2"
              :label="dutchLabels ? 'Delen' : 'Share'"
              :aria-label="
                dutchLabels
                  ? `Deel route: ${route.name}`
                  : `Share route: ${route.name}`
              "
              :loading="sharing === route.id"
              :disabled="sharing !== null"
              class="min-h-11 shrink-0"
              @click="shareRoute(route)"
            />
          </div>
          <div role="status" class="text-muted text-sm">
            <p v-if="shareResult?.id === route.id" class="mt-2">
              {{
                shareResult.url
                  ? dutchLabels
                    ? "Kopieer deze routelink:"
                    : "Copy this route link:"
                  : dutchLabels
                    ? "Routelink gekopieerd."
                    : "Route link copied."
              }}
            </p>
          </div>
          <input
            v-if="shareResult?.id === route.id && shareResult.url"
            readonly
            :value="shareResult.url"
            :aria-label="dutchLabels ? 'Routelink' : 'Route link'"
            class="border-default mt-2 w-full min-w-0 rounded-md border px-2 py-1 text-sm"
            @focus="($event.target as HTMLInputElement).select()"
          />
        </li>
      </ul>
      <AppEmptyState v-else title="No routes recorded" />
    </template>
    <template #reviews><slot name="reviews" /></template>
  </AppTabs>
</template>
