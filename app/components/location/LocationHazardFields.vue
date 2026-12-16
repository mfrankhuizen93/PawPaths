<script setup lang="ts">
import {
  locationHazards,
  isLocationHazardState,
  type LocationHazardKey,
  type LocationHazardStates,
} from "#shared/utils/location-hazards";

const hazards = defineModel<LocationHazardStates>({ default: () => ({}) });
const options = [
  { label: "Not set (use existing tags)", value: "unset" },
  { label: "Present", value: "yes" },
  { label: "Confirmed absent", value: "no" },
  { label: "Unknown", value: "unknown" },
];
function update(key: LocationHazardKey, value: string) {
  const next = { ...hazards.value };
  if (isLocationHazardState(value)) next[key] = value;
  else delete next[key];
  hazards.value = next;
}
</script>

<template>
  <details class="border-default rounded-lg border p-3">
    <summary class="cursor-pointer font-medium">Record hazards</summary>
    <p class="text-muted mt-2 text-sm">
      Only choose “Confirmed absent” when you know it is not present.
    </p>
    <div class="mt-3 grid gap-3 sm:grid-cols-2">
      <UFormField
        v-for="{ key, label } in locationHazards"
        :key="key"
        :label="label"
      >
        <USelect
          :model-value="hazards[key] ?? 'unset'"
          :items="options"
          class="w-full"
          :ui="{ base: 'text-base' }"
          @update:model-value="update(key, $event)"
        />
      </UFormField>
    </div>
  </details>
</template>
