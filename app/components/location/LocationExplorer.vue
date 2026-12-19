<script lang="ts" setup>
import type {
  EditableLocationFields,
  LocationFilters,
  LocationListItem,
  LocationReview,
  LocationsResponse,
} from "#shared/types/locations";
import {
  readLocationSearch,
  writeLocationSearch,
} from "#shared/utils/location-search";
import AppEmptyState from "~/components/common/AppEmptyState.vue";
import type { SearchBounds } from "#shared/utils/location-search";
import LocationAreaReviews from "~/components/location/LocationAreaReviews.vue";
import LocationSearchToolbar from "~/components/location/LocationSearchToolbar.vue";
import LocationSearchResults from "~/components/location/LocationSearchResults.vue";
import LocationSearchCard from "~/components/location/LocationSearchCard.vue";
import LocationNavigation from "~/components/location/LocationNavigation.vue";
import AppDrawer from "~/components/drawer/AppDrawer.vue";
import AppDrawerActions from "~/components/drawer/AppDrawerActions.vue";
import {
  canDeleteLocation,
  canSuggestLocationUnavailable,
} from "#shared/utils/location-permissions";

const route = useRoute();
const dutchLabels = useState("walking-area-dutch-labels", () => {
  const language = import.meta.server
    ? useRequestHeader("accept-language")?.split(",")[0]
    : navigator.language;
  return /^nl(?:-|$)/i.test(language ?? "");
});
const router = useRouter();
const { isAdmin, isSignedIn, user } = useAuth();
const addLocationDrawerOpen = useAddLocationDrawer();
const toast = useToast();

const typeOptions: Record<string, { icon: string; label: string }> = {
  park: {
    icon: "i-ph:park",
    label: "Park",
  },
  "nature reserve": {
    icon: "i-material-symbols:forest-rounded",
    label: "Nature Reserve",
  },
  "dog playground": {
    icon: "i-cil:dog",
    label: "Dog Playground",
  },
  beach: {
    icon: "i-tabler:beach",
    label: "Beach",
  },
};
const characteristicOptions: Record<string, { icon: string; label: string }> = {
  "off-leash area": {
    icon: "i-tabler:ease-in-out",
    label: "Off-leash Area",
  },
  fenced: {
    icon: "i-tabler:fence",
    label: "Fenced",
  },
  "food and drink": {
    icon: "i-tabler:coffee",
    label: "Food and Drink",
  },
  "horse trails": {
    icon: "i-tabler:horse",
    label: "Horse trails",
  },
  "mountain bike trails": {
    icon: "i-tabler:bike",
    label: "Mountain bike trails",
  },
  "swimming water": {
    icon: "i-tabler:ripple",
    label: "Swimming water",
  },
  "walking trails": {
    icon: "i-tabler:walk",
    label: "Walking trails",
  },
  "wheelchair accessible": {
    icon: "i-tabler:disabled",
    label: "Wheelchair accessible",
  },
};
const warningOptions: Record<string, { icon: string; label: string }> = {
  "cyclists nearby": {
    icon: "i-lucide-bike",
    label: "Cyclists nearby",
  },
  "livestock nearby": {
    icon: "i-lucide-lab:cow-head",
    label: "Livestock nearby",
  },
  "muddy after rain": {
    icon: "i-lucide-cloud-rain",
    label: "Muddy after rain",
  },
  "traffic nearby": {
    icon: "i-lucide-car",
    label: "Traffic nearby",
  },
};
const searchState = computed(() => readLocationSearch(route.query));
const activeFilters = computed({
  get: () => searchState.value.filters,
  set: (filters) => {
    const spatialChanged = (["lat", "lng", "radiusKm"] as const).some(
      (key) => filters[key] !== activeFilters.value[key],
    );
    void router.replace({
      query: writeLocationSearch(
        {
          ...searchState.value,
          filters,
          bounds: spatialChanged ? undefined : searchState.value.bounds,
        },
        route.query,
      ),
    });
  },
});
const searchMode = computed({
  get: () => searchState.value.mode,
  set: (mode) => {
    previewLocation.value = null;
    void router.replace({
      query: writeLocationSearch({ ...searchState.value, mode }, route.query),
    });
  },
});
const previewLocation = ref<LocationListItem | null>(null);
const {
  enabled: travelEnabled,
  mode: travelMode,
  origin: travelOrigin,
  label: travelOriginLabel,
  items: travelItems,
  displayed: travelDisplayed,
  hasMore: travelHasMore,
  pending: travelPending,
  error: travelError,
  clear: clearTravelSort,
  retry: retryTravelSort,
  loadMore: loadMoreTravelItems,
} = useLocationTravel(searchMode, activeFilters);

const mapResults = ref<LocationsResponse | null>(null);
function setSearchBounds(bounds: SearchBounds) {
  if (
    (["west", "east", "south", "north"] as const).every(
      (key) => bounds[key] === searchState.value.bounds?.[key],
    )
  )
    return;
  void router.replace({
    query: writeLocationSearch({ ...searchState.value, bounds }, route.query),
  });
}
const displayedCount = computed(() =>
  searchMode.value === "map"
    ? (mapResults.value?.items.length ?? locations.value.length)
    : (travelDisplayed.value?.length ?? locations.value.length),
);
const displayedTotal = computed(() =>
  searchMode.value === "map"
    ? (mapResults.value?.total ?? total.value)
    : (travelItems.value?.length ?? total.value),
);
const loadingMore = ref(false);
const loadMoreError = ref("");
const nextCursor = ref<string | null>(null);
async function loadMoreLocations() {
  if (!nextCursor.value || loadingMore.value || pending.value) return;
  loadingMore.value = true;
  loadMoreError.value = "";
  const queryKey = JSON.stringify(locationsQuery.value);
  try {
    const response = await $fetch<LocationsResponse>("/api/locations", {
      query: { ...locationsQuery.value, cursor: nextCursor.value },
    });
    if (queryKey !== JSON.stringify(locationsQuery.value)) return;
    locations.value = [...locations.value, ...response.items];
    nextCursor.value = response.nextCursor ?? null;
  } catch {
    if (queryKey === JSON.stringify(locationsQuery.value)) {
      loadMoreError.value = "Could not load more locations. Please try again.";
    }
  } finally {
    loadingMore.value = false;
  }
}
function clearSearch() {
  previewLocation.value = null;
  void router.replace({
    query: writeLocationSearch(
      { filters: {}, mode: searchMode.value, bounds: undefined },
      route.query,
    ),
  });
}

const isSubmittingChange = ref(false);
const isSubmittingReview = ref(false);
const contributionMessage = ref("");
const contributionError = ref("");
const reviewMessage = ref("");
const reviewError = ref("");
const locationMode = ref<"view" | "edit">("view");
const changeBaseline = ref("");
const deleteDialogOpen = ref(false);
const isDeletingLocation = ref(false);
const changeForm = reactive<EditableLocationFields>({
  name: "",
  city: "",
  province: "",
  country: "",
  latitude: null,
  longitude: null,
  type: [],
  characteristics: [],
  description: "",
  relatedUrls: [],
  photos: [],
  coordinatePoints: [],
});
const reviewForm = ref({
  rating: 5,
  text: "",
});

const locationsQuery = computed<LocationFilters & { limit: number }>(
  (previous) => {
    const query = { limit: 20, ...activeFilters.value };
    // Viewport and mode changes must not refetch or reset the paginated list.
    return previous && JSON.stringify(previous) === JSON.stringify(query)
      ? previous
      : query;
  },
);

const {
  data,
  error,
  status: listStatus,
  refresh,
} = await useLazyFetch<LocationsResponse>("/api/locations", {
  query: locationsQuery,
});

const pending = computed(
  () => listStatus.value === "idle" || listStatus.value === "pending",
);
const locations = ref<LocationListItem[]>([]);
const total = ref(0);
const slug = computed(() => {
  const value = route.params.slug ?? route.query.location;
  return Array.isArray(value) ? value[0] || "" : value || "";
});
const {
  data: selectedLocation,
  status: detailStatus,
  error: detailError,
  refresh: retryDetail,
} = await useLazyAsyncData(
  () => `walking-area:${slug.value}`,
  (_app, { signal }) =>
    slug.value
      ? $fetch<LocationListItem>(
          `/api/locations/${encodeURIComponent(slug.value)}`,
          { signal },
        )
      : Promise.resolve(null),
  { deep: true },
);
const missing = computed(() => detailError.value?.statusCode === 404);

if (import.meta.server && route.params.slug && detailError.value) {
  const event = useRequestEvent();
  if (event) setResponseStatus(event, missing.value ? 404 : 503);
}
useHead(() => ({
  title: selectedLocation.value?.name
    ? `${selectedLocation.value.name} · PawPaths`
    : undefined,
}));

const selectedLocationError = ref("");
const isLocationDrawerOpen = computed({
  get: () => Boolean(slug.value),
  set: (open) => {
    if (open || !slug.value || import.meta.server) return;

    closeLocationDrawer();
  },
});
const hasUnsavedLocationChanges = computed(
  () =>
    locationMode.value === "edit" &&
    JSON.stringify(changeForm) !== changeBaseline.value,
);
const currentRole = computed(() => user.value?.role ?? null);
const locationMenuItems = computed(() => [
  [
    {
      label: "Edit",
      icon: "i-lucide-pencil",
      onSelect() {
        requestSuggestEdit();
      },
    },
    ...(canSuggestLocationUnavailable(currentRole.value) &&
    !canDeleteLocation(currentRole.value)
      ? [
          {
            label: "Suggest unavailable",
            icon: "i-lucide-ban",
            onSelect() {
              void suggestLocationUnavailable();
            },
          },
        ]
      : []),
    ...(canDeleteLocation(currentRole.value)
      ? [
          {
            label: "Delete",
            icon: "i-lucide-trash-2",
            color: "error" as const,
            onSelect() {
              deleteDialogOpen.value = true;
            },
          },
        ]
      : []),
  ],
]);

function closeLocationDrawer() {
  locationMode.value = "view";
  if (window.history.state?.fromLocationSearch) {
    router.back();
    return;
  }
  const query = { ...route.query };
  delete query.location;
  void router.replace({ path: "/search", query });
}

function beginEditing() {
  syncChangeForm(selectedLocation.value);
  changeBaseline.value = JSON.stringify(changeForm);
  contributionError.value = "";
  contributionMessage.value = "";
  locationMode.value = "edit";
}

function requestSuggestEdit() {
  if (!isSignedIn.value) return;
  beginEditing();
}

const selectedLocationMeta = computed(() =>
  [
    selectedLocation.value?.city,
    selectedLocation.value?.province,
    selectedLocation.value?.country,
  ]
    .filter(Boolean)
    .join(", "),
);
watch(
  data,
  (response) => {
    loadMoreError.value = "";
    locations.value = response?.items ?? [];
    total.value = response?.total ?? 0;
    nextCursor.value = response?.nextCursor ?? null;
  },
  { immediate: true },
);

function applyMapResults(response: LocationsResponse) {
  mapResults.value = response;
}

function openAddLocation() {
  if (isSignedIn.value) {
    addLocationDrawerOpen.value = true;
  }
}

function getErrorMessage(errorValue: unknown) {
  if (
    typeof errorValue === "object" &&
    errorValue &&
    "data" in errorValue &&
    typeof errorValue.data === "object" &&
    errorValue.data &&
    "statusMessage" in errorValue.data
  ) {
    return String(errorValue.data.statusMessage);
  }

  return errorValue instanceof Error
    ? errorValue.message
    : "Something went wrong. Please try again.";
}

function syncChangeForm(location: LocationListItem | null) {
  changeForm.name = location?.name ?? "";
  changeForm.city = location?.city ?? "";
  changeForm.province = location?.province ?? "";
  changeForm.country = location?.country ?? "Netherlands";
  changeForm.latitude = location?.latitude ?? null;
  changeForm.longitude = location?.longitude ?? null;
  changeForm.type = [...(location?.type ?? [])];
  changeForm.characteristics = [...(location?.characteristics ?? [])];
  changeForm.attributes = location?.attributes
    ? { ...location.attributes }
    : undefined;
  changeForm.routes = location?.routes?.map((route) => ({ ...route }));
  changeForm.description = location?.description ?? "";
  changeForm.relatedUrls = (location?.relatedUrls ?? []).map((url) => ({
    ...url,
  }));
  changeForm.photos = (location?.photos ?? []).map((photo) => ({ ...photo }));
  changeForm.coordinatePoints = (location?.coordinatePoints ?? []).map(
    (point) => ({ ...point }),
  );
}

async function submitChange() {
  if (!selectedLocation.value || isSubmittingChange.value) return;

  contributionError.value = "";
  contributionMessage.value = "";
  isSubmittingChange.value = true;

  try {
    await $fetch(`/api/locations/${selectedLocation.value.slug}/changes`, {
      method: "POST",
      body: changeForm,
    });
    syncChangeForm(selectedLocation.value);
    changeBaseline.value = JSON.stringify(changeForm);
    locationMode.value = "view";
    toast.add({
      title: "Changes submitted",
      description: "Your changes will be reviewed before they appear.",
      color: "success",
      icon: "i-lucide-circle-check",
    });
  } catch (errorValue) {
    contributionError.value = getErrorMessage(errorValue);
  } finally {
    isSubmittingChange.value = false;
  }
}

function getUnavailableSuggestionDescription(description: string | undefined) {
  const note =
    "**Maintainer note**\nThis location may no longer be available, relevant, or open. Please verify before keeping it published.";
  const currentDescription = description?.trim();

  return currentDescription ? `${note}\n\n${currentDescription}` : note;
}

async function suggestLocationUnavailable() {
  if (
    !selectedLocation.value ||
    !canSuggestLocationUnavailable(currentRole.value) ||
    canDeleteLocation(currentRole.value) ||
    isSubmittingChange.value
  ) {
    return;
  }

  syncChangeForm(selectedLocation.value);
  changeForm.description = getUnavailableSuggestionDescription(
    changeForm.description,
  );
  changeBaseline.value = JSON.stringify({});

  await submitChange();
}

async function deleteLocation() {
  if (!selectedLocation.value || !canDeleteLocation(currentRole.value)) return;

  isDeletingLocation.value = true;

  try {
    await $fetch(`/api/locations/${selectedLocation.value.slug}`, {
      method: "DELETE",
    });
    locations.value = locations.value.filter(
      (location) => location.id !== selectedLocation.value?.id,
    );
    deleteDialogOpen.value = false;
    closeLocationDrawer();
  } catch (errorValue) {
    selectedLocationError.value = getErrorMessage(errorValue);
  } finally {
    isDeletingLocation.value = false;
  }
}

async function submitReview() {
  const location = selectedLocation.value;
  if (!location || isSubmittingReview.value) return;

  reviewError.value = "";
  reviewMessage.value = "";
  isSubmittingReview.value = true;

  try {
    const response = await $fetch<{ review: LocationReview }>(
      `/api/locations/${encodeURIComponent(location.slug)}/reviews`,
      {
        method: "POST",
        body: reviewForm.value,
      },
    );
    location.reviews = [...(location.reviews ?? []), response.review];
    location.reviewCount += 1;
    reviewForm.value.rating = 5;
    reviewForm.value.text = "";
    reviewMessage.value = "Review added. Thank you.";
  } catch (errorValue) {
    reviewError.value = getErrorMessage(errorValue);
  } finally {
    isSubmittingReview.value = false;
  }
}

function getTypeMeta(type: string) {
  return (
    typeOptions[type] ?? {
      icon: "i-ph:park",
      label: type,
    }
  );
}
function getCharacteristicMeta(characteristic: string) {
  return (
    characteristicOptions[characteristic] ?? {
      icon: "i-lucide-triangle-alert",
      label: characteristic,
    }
  );
}
function getWarningMeta(warning: string) {
  return (
    warningOptions[warning] ?? {
      icon: "i-lucide-triangle-alert",
      label: warning,
    }
  );
}

watch(
  () => JSON.stringify(activeFilters.value),
  () => {
    previewLocation.value = null;
    mapResults.value = null;
  },
);

watch(
  selectedLocation,
  (location) => {
    locationMode.value = "view";
    syncChangeForm(location);
    changeBaseline.value = JSON.stringify(changeForm);
    contributionError.value = "";
    contributionMessage.value = "";
    reviewError.value = "";
    reviewMessage.value = "";
    reviewForm.value = { rating: 5, text: "" };
  },
  { immediate: true },
);
</script>

<template>
  <div class="relative flex h-full min-h-0 flex-col">
    <LocationSearchToolbar
      v-model="activeFilters"
      v-model:mode="searchMode"
      :result-count="displayedCount"
      :total="displayedTotal"
      :truncated="searchMode === 'map' && mapResults?.metadata.truncated"
      @add="openAddLocation"
    >
      <template v-if="searchMode === 'list'" #sort>
        <LocationTravelSort
          :applied="Boolean(travelItems)"
          :enabled="travelEnabled"
          :mode="travelMode"
          :origin="travelOriginLabel"
          @select="travelOrigin = $event"
          @clear="clearTravelSort"
        />
      </template>
    </LocationSearchToolbar>
    <UAlert
      v-if="searchMode === 'list' && travelError"
      :title="travelError"
      color="warning"
      :actions="[{ label: 'Retry travel times', onClick: retryTravelSort }]"
    />
    <UAlert
      v-if="(error && !travelItems) || selectedLocationError"
      :title="selectedLocationError || 'Could not load locations'"
      color="error"
      :actions="[{ label: 'Retry', onClick: () => refresh() }]"
    />
    <div class="relative min-h-0 flex-1">
      <LocationSearchResults
        v-if="searchMode === 'list'"
        v-show="!error || travelItems"
        :locations="travelDisplayed ?? locations"
        :pending="travelPending || (!travelItems && pending)"
        :more="travelItems ? travelHasMore : Boolean(nextCursor)"
        :loading-more="!travelItems && loadingMore"
        :load-more-error="travelItems ? '' : loadMoreError"
        :load-more="travelItems ? loadMoreTravelItems : loadMoreLocations"
        @clear="clearSearch"
      />
      <ClientOnly v-else>
        <LazyAppLocation
          :filters="activeFilters"
          :search-bounds="searchState.bounds"
          :show-toolbar="false"
          :limit="1000"
          :location="previewLocation ?? selectedLocation"
          :locations="locations"
          class="h-full"
          variant="search"
          @location-selected="previewLocation = $event"
          @locations-loaded="applyMapResults"
          @bounds-changed="setSearchBounds"
        />
        <template #fallback
          ><USkeleton class="size-full rounded-none"
        /></template>
      </ClientOnly>
      <div
        v-if="searchMode === 'map' && previewLocation"
        class="absolute inset-x-3 bottom-3 z-10 mx-auto max-w-md"
        aria-live="polite"
      >
        <LocationSearchCard :location="previewLocation" />
      </div>
    </div>

    <AppDrawer
      :dirty="hasUnsavedLocationChanges"
      :loading="detailStatus === 'pending' || detailStatus === 'idle'"
      full-height
      :scroll-body="false"
      :open="isLocationDrawerOpen"
      :title="selectedLocation?.name || 'Walking area'"
      @update:open="isLocationDrawerOpen = $event"
    >
      <template #header>
        <div v-if="selectedLocation" class="flex flex-col gap-4">
          <div class="flex items-start gap-3">
            <div class="min-w-0 flex-1">
              <p
                v-if="selectedLocation?.type?.[0]"
                class="text-primary text-sm font-semibold"
              >
                {{ getTypeMeta(selectedLocation.type[0])?.label }}
              </p>
              <h2 class="font-title text-highlighted text-2xl font-extrabold">
                {{ selectedLocation?.name }}
              </h2>
              <p v-if="selectedLocationMeta" class="text-muted text-sm">
                {{ selectedLocationMeta }}
              </p>
            </div>

            <UDropdownMenu v-if="isSignedIn" :items="locationMenuItems">
              <UButton
                aria-label="Location actions"
                color="neutral"
                icon="i-lucide-ellipsis-vertical"
                variant="ghost"
              />
            </UDropdownMenu>
          </div>

          <div class="flex gap-3 overflow-x-auto pb-1">
            <LocationNavigation
              :key="selectedLocation.id"
              :points="selectedLocation.coordinatePoints"
              :general-location="selectedLocation"
              :label="dutchLabels ? 'Navigeer' : 'Navigate'"
            />
            <UButton
              color="neutral"
              icon="i-lucide-pencil"
              v-if="isSignedIn"
              label="Suggest edit"
              variant="soft"
              @click="requestSuggestEdit"
            />
          </div>
        </div>
      </template>
      <template #default>
        <AppEmptyState
          v-if="detailError"
          :title="
            missing
              ? 'Walking area unavailable'
              : 'Could not load this walking area'
          "
          :description="
            missing ? 'This location may have been removed.' : undefined
          "
          :action-label="missing ? 'Back to search' : 'Retry'"
          @action="missing ? closeLocationDrawer() : retryDetail()"
        />
        <LazyAppLocationForm
          v-else-if="selectedLocation"
          :public-location="selectedLocation"
          :dutch-labels="dutchLabels"
          v-model="changeForm"
          :can-generate-description="isAdmin"
          :contained="false"
          :error="contributionError"
          form-id="location-detail-form"
          scroll-panel
          :message="contributionMessage"
          :readonly="locationMode === 'view'"
          :reset-key="`${selectedLocation.id}-${locationMode}`"
          :show-features="locationMode === 'edit'"
          :show-reviews="locationMode === 'view'"
          :show-submit="false"
          :submitting="isSubmittingChange"
          @submit="submitChange"
        >
          <template #area-badges>
            <div
              v-if="selectedLocation?.characteristics?.length"
              class="flex flex-wrap gap-2"
            >
              <UBadge
                v-for="characteristic in selectedLocation.characteristics"
                :key="characteristic"
                color="neutral"
                variant="soft"
              >
                <span>{{ getCharacteristicMeta(characteristic).label }}</span>
              </UBadge>
            </div>
            <div class="flex flex-wrap gap-2">
              <UBadge
                v-for="warning in selectedLocation.warnings"
                :key="warning"
                color="error"
                variant="soft"
              >
                {{ getWarningMeta(warning).label }}
              </UBadge>
            </div>
          </template>
          <template #reviews>
            <LocationAreaReviews
              v-model="reviewForm"
              :reviews="selectedLocation.reviews"
              :is-signed-in="isSignedIn"
              :is-submitting-review="isSubmittingReview"
              :review-error="reviewError"
              :review-message="reviewMessage"
              @submit="submitReview"
            />
          </template>
        </LazyAppLocationForm>
      </template>

      <template
        v-if="selectedLocation && locationMode === 'edit'"
        #actions="{ close }"
      >
        <AppDrawerActions>
          <UButton
            color="neutral"
            label="Cancel"
            type="button"
            variant="subtle"
            @click="close"
          />
          <UButton
            form="location-detail-form"
            icon="i-lucide-save"
            label="Save"
            :loading="isSubmittingChange"
            type="submit"
          />
        </AppDrawerActions>
      </template>
    </AppDrawer>

    <UModal
      v-model:open="deleteDialogOpen"
      :close="false"
      description="This permanently removes the location from PawPaths."
      title="Delete this location?"
    >
      <template #footer>
        <AppDrawerActions>
          <UButton
            color="neutral"
            label="Cancel"
            variant="subtle"
            @click="deleteDialogOpen = false"
          />
          <UButton
            color="error"
            icon="i-lucide-trash-2"
            label="Delete"
            :loading="isDeletingLocation"
            @click="deleteLocation"
          />
        </AppDrawerActions>
      </template>
    </UModal>

    <LazyLocationAddDrawer v-if="isSignedIn" />
  </div>
</template>

<style scoped></style>
