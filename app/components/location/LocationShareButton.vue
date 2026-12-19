<script setup lang="ts">
import type { LocationListItem } from "#shared/types/locations";
import { getLocationPath } from "#shared/utils/location-route";

const props = defineProps<{
  location: LocationListItem;
  dutchLabels?: boolean;
}>();
const toast = useToast();
const sharing = ref(false);
const manualLink = ref("");

async function shareLocation() {
  if (sharing.value) return;
  const url = new URL(getLocationPath(props.location), window.location.origin)
    .href;
  manualLink.value = "";
  sharing.value = true;
  try {
    try {
      if (navigator.share) {
        await navigator.share({ title: props.location.name, url });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.add({
        title: props.dutchLabels
          ? "Locatielink gekopieerd"
          : "Location link copied",
        color: "success",
      });
    } catch {
      manualLink.value = url;
    }
  } finally {
    sharing.value = false;
  }
}
</script>

<template>
  <div class="contents">
    <UButton
      type="button"
      color="neutral"
      variant="soft"
      icon="i-lucide-share"
      :aria-label="dutchLabels ? 'Deel locatie' : 'Share location'"
      :title="dutchLabels ? 'Deel locatie' : 'Share location'"
      :loading="sharing"
      square
      class="shrink-0 justify-center"
      @click="shareLocation"
    />
    <label v-if="manualLink" class="text-muted order-last w-full text-sm">
      {{
        dutchLabels ? "Kopieer deze locatielink:" : "Copy this location link:"
      }}
      <input
        readonly
        :value="manualLink"
        class="border-default mt-1 w-full min-w-0 rounded-md border px-2 py-1"
        @focus="($event.target as HTMLInputElement).select()"
      />
    </label>
  </div>
</template>
