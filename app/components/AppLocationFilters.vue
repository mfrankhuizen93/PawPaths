<script lang="ts" setup>
import type { LocationFilters } from "#shared/types/locations";
import {
  searchFacilities,
  searchOffLeash,
  searchTypes,
} from "#shared/utils/location-search";
import {
  locationHazards,
  type LocationHazardKey,
} from "#shared/utils/location-hazards";
const props = withDefaults(
  defineProps<{
    resultCount?: number;
    total?: number;
    mode?: "map" | "list";
  }>(),
  {
    resultCount: 0,
    total: 0,
    mode: "map",
  },
);
const filters = defineModel<LocationFilters>({ default: () => ({}) });
const legacyFields = [
  { key: "characteristic", label: "With characteristics" },
  { key: "excludeCharacteristic", label: "Without characteristics" },
  { key: "excludeType", label: "Excluded area types" },
  { key: "avoid", label: "Legacy activity exclusions" },
  { key: "hazard", label: "Legacy hazard filters" },
] as const;
const attributeFields = [
  { key: "swimming", label: "Swimming water" },
  { key: "fenced", label: "Fenced" },
  { key: "wheelchairAccessible", label: "Wheelchair accessible" },
].map((field) => ({
  ...field,
  items: [
    { label: "Any", value: "any" },
    { label: "Yes", value: "yes" },
    { label: "No", value: "no" },
    { label: "Unknown", value: "unknown" },
  ],
}));
const collectionFields = [
  { key: "type", label: "Area type", values: searchTypes },
  { key: "facility", label: "Facilities", values: searchFacilities },
] as const;
function setValue(key: string, value: unknown) {
  const next = { ...filters.value };
  if (
    value === "any" ||
    value === undefined ||
    (Array.isArray(value) && !value.length)
  )
    delete next[key as keyof LocationFilters];
  else Object.assign(next, { [key]: value });
  filters.value = next;
}
function toggleOption(key: "offLeash", value: string) {
  const values: string[] = filters.value[key] ?? [];
  setValue(
    key,
    values.includes(value)
      ? values.filter((item) => item !== value)
      : [...values, value],
  );
}
const offLeashBoth = computed(
  () =>
    filters.value.offLeash?.includes("partial") === true &&
    filters.value.offLeash.includes("everywhere"),
);
function toggleBothOffLeash() {
  const other = (filters.value.offLeash ?? []).filter(
    (value) => value !== "partial" && value !== "everywhere",
  );
  setValue(
    "offLeash",
    offLeashBoth.value ? other : [...other, "partial", "everywhere"],
  );
}
const hazardOptions = [
  { label: "Any", value: "any" },
  { label: "With", value: "yes" },
  { label: "Without (confirmed absent)", value: "no" },
  { label: "Unknown", value: "unknown" },
];
function getHazardFilter(key: LocationHazardKey) {
  return (
    filters.value.hazardState
      ?.find((value) => value.startsWith(`${key}:`))
      ?.slice(key.length + 1) ?? "any"
  );
}
function setHazardFilter(key: LocationHazardKey, state: string) {
  const next = { ...filters.value };
  const choices = (next.hazardState ?? []).filter(
    (value) => !value.startsWith(`${key}:`),
  );
  if (state !== "any") choices.push(`${key}:${state}`);
  if (choices.length) next.hazardState = choices;
  else delete next.hazardState;
  const hazards = next.hazard?.filter(
    (value) =>
      value !== key && !(key === "livestock nearby" && value === "livestock"),
  );
  const avoid = next.avoid?.filter(
    (value) =>
      !(key === "horse trails" && value === "horses") &&
      !(key === "mountain bike trails" && value === "bike-trails"),
  );
  const excludedCharacteristics = next.excludeCharacteristic?.filter(
    (value) => value !== key,
  );
  const includedCharacteristics = next.characteristic?.filter(
    (value) => value !== key,
  );
  if (hazards?.length) next.hazard = hazards;
  else delete next.hazard;
  if (avoid?.length) next.avoid = avoid;
  else delete next.avoid;
  if (excludedCharacteristics?.length)
    next.excludeCharacteristic = excludedCharacteristics;
  else delete next.excludeCharacteristic;
  if (includedCharacteristics?.length)
    next.characteristic = includedCharacteristics;
  else delete next.characteristic;
  filters.value = next;
}
function clearFilters() {
  const { q, lat, lng, radiusKm } = filters.value;
  filters.value = {
    ...(q ? { q } : {}),
    ...(props.mode === "list" && lat !== undefined && lng !== undefined
      ? { lat, lng, radiusKm }
      : {}),
  };
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p class="text-muted text-sm">
      Filters match recorded information. Missing information never means no.
    </p>
    <template v-for="field in legacyFields" :key="field.key">
      <div
        v-if="filters[field.key]?.length"
        class="flex flex-wrap items-center gap-2"
      >
        <span class="text-sm"
          >{{ field.label }}: {{ filters[field.key]?.join(", ") }}</span
        >
        <UButton
          :aria-label="`Clear ${field.label.toLowerCase()}`"
          label="Clear"
          color="neutral"
          variant="soft"
          @click="setValue(field.key, undefined)"
        />
      </div>
    </template>
    <fieldset class="flex flex-col gap-2">
      <legend class="text-sm font-medium">Off-leash</legend>
      <p class="text-muted text-sm">
        Choose one or more options. No selection shows all.
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          label="Off-leash in all or part"
          :aria-pressed="offLeashBoth"
          :variant="offLeashBoth ? 'solid' : 'soft'"
          class="min-h-10"
          type="button"
          @click="toggleBothOffLeash"
        />
        <UButton
          v-for="option in searchOffLeash"
          :key="option.value"
          :label="option.label"
          :aria-pressed="filters.offLeash?.includes(option.value) ?? false"
          :variant="filters.offLeash?.includes(option.value) ? 'solid' : 'soft'"
          class="min-h-10"
          type="button"
          @click="toggleOption('offLeash', option.value)"
        />
      </div>
    </fieldset>
    <fieldset class="flex flex-col gap-2">
      <legend class="text-sm font-medium">Hazards</legend>
      <p class="text-muted text-sm">
        “Without” means confirmed absent. If we have no information either way,
        choose “Unknown”.
      </p>
      <div class="grid gap-3 sm:grid-cols-2">
        <UFormField
          v-for="{ key, label } in locationHazards"
          :key="key"
          :label="label"
        >
          <USelect
            :model-value="getHazardFilter(key)"
            :items="hazardOptions"
            class="w-full"
            :ui="{ base: 'text-base' }"
            @update:model-value="setHazardFilter(key, $event)"
          />
        </UFormField>
      </div>
    </fieldset>
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        v-for="field in attributeFields"
        :key="field.key"
        :label="field.label"
      >
        <USelect
          :model-value="
            String(filters[field.key as keyof LocationFilters] ?? 'any')
          "
          :items="field.items"
          class="w-full"
          :ui="{ base: 'text-base' }"
          @update:model-value="setValue(field.key, $event)"
        />
      </UFormField>
      <UFormField label="Parking">
        <USelect
          :model-value="filters.parking ?? 'any'"
          :items="[
            { label: 'Any', value: 'any' },
            { label: 'Recorded parking', value: 'yes' },
          ]"
          class="w-full"
          :ui="{ base: 'text-base' }"
          @update:model-value="setValue('parking', $event)"
        />
      </UFormField>
      <UFormField label="Minimum rating">
        <USelect
          :model-value="String(filters.minRating ?? 'any')"
          :items="[
            { label: 'Any rating', value: 'any' },
            ...[1, 2, 3, 4, 5].map((value) => ({
              label: `${value}+ stars`,
              value: String(value),
            })),
          ]"
          class="w-full"
          :ui="{ base: 'text-base' }"
          @update:model-value="
            setValue('minRating', $event === 'any' ? undefined : Number($event))
          "
        />
      </UFormField>
      <UFormField
        v-for="field in collectionFields"
        :key="field.key"
        :label="field.label"
      >
        <USelect
          :model-value="filters[field.key] ?? []"
          multiple
          :items="
            field.values.map((value) => ({
              label: value.replaceAll('-', ' '),
              value,
            }))
          "
          placeholder="Any"
          class="w-full"
          :ui="{ base: 'text-base' }"
          @update:model-value="setValue(field.key, $event)"
        />
      </UFormField>
    </div>
    <template v-if="mode === 'map'">
      <USeparator label="Distance" />
      <LocationDistanceControls v-model="filters" mode="map" />
    </template>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p role="status" class="text-muted text-sm">
        {{ resultCount }} shown · {{ total }} matching locations
      </p>
      <UButton
        label="Clear filters"
        color="neutral"
        variant="ghost"
        @click="clearFilters"
      />
    </div>
  </div>
</template>
