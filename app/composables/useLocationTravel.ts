import type { Ref } from "vue";
import type {
  LocationListItem,
  LocationFilters,
} from "#shared/types/locations";
import type { LocationCoordinates } from "#shared/utils/location-coordinates";
import { normalizeTravelMode } from "#shared/utils/travel-mode";

export function useLocationTravel(
  view: Ref<"map" | "list">,
  filters: Ref<LocationFilters>,
) {
  const { user } = useAuth();
  const enabled = useRuntimeConfig().public.travelTimesEnabled;
  const mode = computed(() => normalizeTravelMode(user.value?.travelMode));
  // Keep the origin in this mounted search only; do not put it in a shareable URL.
  const origin = ref<(LocationCoordinates & { label: string }) | null>(null);
  const items = shallowRef<LocationListItem[] | null>(null);
  const pending = ref(false);
  const error = ref("");
  const pageSize = 20;
  const displayedLimit = ref(pageSize);
  const label = computed(() => origin.value?.label);
  const reload = ref(0);
  const request = computed(() => {
    if (!enabled || view.value !== "list" || !origin.value) return "";
    const { lat, lng, radiusKm, ...searchFilters } = filters.value;
    void lat;
    void lng;
    void radiusKm;
    const latitude = Math.round(origin.value.latitude * 1000) / 1000;
    const longitude = Math.round(origin.value.longitude * 1000) / 1000;
    return JSON.stringify({
      origin: { latitude, longitude },
      mode: mode.value,
      filters: searchFilters,
    });
  });
  let completedRequest = "";
  watch([request, reload], ([payload], previous, onCleanup) => {
    if (!payload) {
      pending.value = false;
      return;
    }
    const retry = previous[1] !== reload.value && previous[0] === payload;
    if (!retry && completedRequest === payload && items.value) {
      pending.value = false;
      error.value = "";
      return;
    }
    const controller = new AbortController();
    items.value = null;
    pending.value = true;
    displayedLimit.value = pageSize;
    error.value = "";
    const timer = setTimeout(async () => {
      try {
        const response = await $fetch<{ items: LocationListItem[] }>(
          "/api/locations/travel",
          {
            method: "POST",
            body: JSON.parse(payload),
            signal: controller.signal,
            retry: 0,
          },
        );
        if (!controller.signal.aborted) {
          completedRequest = payload;
          items.value = response.items;
        }
      } catch (reason) {
        if (controller.signal.aborted) return;
        const status = (reason as { statusCode?: number }).statusCode;
        error.value =
          status === 422
            ? "Narrow your search before sorting by travel time."
            : status === 429
              ? "Travel time estimates reached today's limit. Try again tomorrow."
              : "Travel time estimates are unavailable. Showing the regular results.";
      } finally {
        if (!controller.signal.aborted) pending.value = false;
      }
    }, 350);
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  });

  function clear() {
    origin.value = null;
    items.value = null;
    completedRequest = "";
    error.value = "";
  }
  async function loadMore() {
    displayedLimit.value += pageSize;
  }
  return {
    enabled,
    mode,
    origin,
    label,
    items,
    pending,
    error,
    clear,
    loadMore,
    retry: () => {
      reload.value++;
    },
    displayed: computed(() => items.value?.slice(0, displayedLimit.value)),
    hasMore: computed(
      () => items.value !== null && displayedLimit.value < items.value.length,
    ),
  };
}
