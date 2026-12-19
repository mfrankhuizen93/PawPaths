export const travelModes = ["car", "bike", "walk"] as const;
export type TravelMode = (typeof travelModes)[number];

export function isTravelMode(value: unknown): value is TravelMode {
  return (
    typeof value === "string" && travelModes.some((mode) => mode === value)
  );
}

export function normalizeTravelMode(value: unknown): TravelMode {
  return isTravelMode(value) ? value : "car";
}

export const travelModeOptions = [
  { label: "Car", value: "car" },
  { label: "Bike", value: "bike" },
  { label: "Walking", value: "walk" },
] as const;
