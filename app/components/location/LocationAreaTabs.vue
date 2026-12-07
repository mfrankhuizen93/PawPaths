<script setup lang="ts">
import type {
  LocationCoordinatePoint,
  LocationListItem,
} from "#shared/types/locations";
import { isValidLocationCoordinates } from "#shared/utils/location-coordinates";
import AppTabs from "~/components/common/AppTabs.vue";
import AppEmptyState from "~/components/common/AppEmptyState.vue";
import AppMarkdownText from "~/components/common/AppMarkdownText.vue";
import AppPhotoLanes from "~/components/AppPhotoLanes.vue";

const props = defineProps<{
  location: LocationListItem;
  dutchLabels?: boolean;
  markers: {
    id: string;
    label: string;
    kind: LocationCoordinatePoint["kind"];
    latitude?: number | null;
    longitude?: number | null;
  }[];
}>();
const tabs = computed(() => [
  { label: props.dutchLabels ? "Overzicht" : "Overview", slot: "overview" },
  { label: props.dutchLabels ? "Kaart" : "Map", slot: "map" },
  { label: "Routes", slot: "routes" },
  { label: "Reviews", slot: "reviews" },
]);
const positions = computed(() =>
  props.markers.filter(isValidLocationCoordinates),
);
function isWebLink(value: string) {
  return URL.canParse(value) && /^https?:\/\//i.test(value);
}
</script>

<template>
  <AppTabs :items="tabs" scroll-panel>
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
      <ul v-if="location.routes?.length" class="grid gap-3 py-3">
        <li v-for="route in location.routes" :key="route.id">
          <UButton
            v-if="isWebLink(route.url)"
            :to="route.url"
            target="_blank"
            rel="noopener noreferrer"
            :label="route.name"
            variant="link"
          />
          <span v-else>{{ route.name }}</span>
        </li>
      </ul>
      <AppEmptyState v-else title="No routes recorded" />
    </template>
    <template #reviews><slot name="reviews" /></template>
  </AppTabs>
</template>
