<script setup lang="ts">
import type { LocationListItem } from "#shared/types/locations";
import { getLocationPath } from "#shared/utils/location-route";

const props = defineProps<{ location: LocationListItem; featured?: boolean }>();
const route = useRoute();
const photo = computed(() => props.location.photos?.[0]?.url);
const failedPhoto = ref<string>();
const image = useTemplateRef<HTMLImageElement>("image");
// A server-rendered image can fail before Vue attaches its error listener.
onMounted(() => {
  if (image.value?.complete && !image.value.naturalWidth)
    failedPhoto.value = photo.value;
});

const detailLink = computed(() => {
  const query = { ...route.query };
  delete query.location;
  return {
    path: getLocationPath(props.location),
    query,
    state: { fromLocationSearch: true },
  };
});
</script>

<template>
  <article>
    <UButton
      :aria-label="`View details for ${location.name}`"
      aria-haspopup="dialog"
      class="border-default bg-default hover:bg-elevated focus-visible:ring-primary w-full overflow-hidden rounded-lg border text-left whitespace-normal focus-visible:ring-2"
      :class="
        featured ? 'h-full flex-col items-stretch gap-0 p-0' : 'gap-3 p-3'
      "
      color="neutral"
      variant="ghost"
      :trailing-icon="featured ? undefined : 'i-lucide-chevron-right'"
      :ui="{ trailingIcon: 'text-dimmed shrink-0' }"
      :to="detailLink"
    >
      <img
        v-if="photo && photo !== failedPhoto"
        ref="image"
        :src="photo"
        @error="failedPhoto = photo"
        alt=""
        class="shrink-0 object-cover"
        :class="featured ? 'aspect-[2/1] w-full' : 'size-20 rounded-md'"
        loading="lazy"
      />
      <span
        v-else-if="featured"
        class="bg-elevated text-muted grid aspect-[2/1] w-full place-items-center"
        aria-label="No photo available"
        role="img"
      >
        <UIcon name="i-lucide-trees" class="size-12" />
      </span>
      <span class="min-w-0 flex-1" :class="featured && 'p-4 sm:p-5'">
        <span
          class="text-highlighted block font-semibold"
          :class="featured ? 'font-title text-xl' : 'text-base'"
          >{{ location.name }}</span
        >
        <span class="text-muted block text-sm font-normal">
          {{
            [location.city || location.province, location.country]
              .filter(Boolean)
              .join(", ")
          }}
        </span>
        <span class="text-muted block text-sm font-normal">
          {{
            location.averageRating == null
              ? "Unrated"
              : `${location.averageRating} / 5 · ${location.ratingCount} ratings`
          }}
        </span>
        <span
          v-if="location.travelSeconds !== undefined"
          class="text-muted block text-sm font-normal"
        >
          {{
            location.travelSeconds === null
              ? "Travel time unavailable"
              : `About ${Math.max(1, Math.round(location.travelSeconds / 60))} min away`
          }}
        </span>
        <span
          v-if="location.characteristics?.length"
          class="mt-2 flex flex-wrap gap-1"
        >
          <UBadge
            v-for="feature in location.characteristics.slice(0, 2)"
            :key="feature"
            color="neutral"
            variant="soft"
            >{{ feature }}</UBadge
          >
        </span>
      </span>
    </UButton>
  </article>
</template>
