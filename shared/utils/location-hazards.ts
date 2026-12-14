/** Per-area recorded conditions. Tags/markers are positive evidence only. */
export const locationHazards = [
  {
    key: "horse trails",
    label: "Horses or horse trails",
    tags: ["horse trails", "horses", "horses nearby"],
  },
  {
    key: "mountain bike trails",
    label: "BMX or mountain bike trails",
    tags: [
      "mountain bike trails",
      "bmx",
      "bmx trails",
      "bmx track",
      "bmx tracks",
    ],
  },
  {
    key: "cyclists nearby",
    label: "Cyclists nearby",
    tags: ["cyclists nearby"],
  },
  {
    key: "livestock nearby",
    label: "Livestock nearby",
    tags: ["livestock nearby", "livestock"],
    pointKind: "livestock",
  },
  {
    key: "muddy after rain",
    label: "Muddy after rain",
    tags: ["muddy after rain"],
  },
  { key: "traffic nearby", label: "Traffic nearby", tags: ["traffic nearby"] },
  {
    key: "hazard",
    label: "Other marked hazard",
    tags: ["hazard"],
    pointKind: "hazard",
  },
] as const;

export type LocationHazardKey = (typeof locationHazards)[number]["key"];
export type LocationHazardState = "yes" | "no" | "unknown";
export type LocationHazardStates = Partial<
  Record<LocationHazardKey, LocationHazardState>
>;

export function isLocationHazardState(
  value: unknown,
): value is LocationHazardState {
  return value === "yes" || value === "no" || value === "unknown";
}

export function isLocationHazardFilter(value: unknown): value is "yes" | "no" {
  return value === "yes" || value === "no";
}

export function normalizeLocationHazards(value: unknown): LocationHazardStates {
  const result: LocationHazardStates = {};
  if (!value || typeof value !== "object") return result;
  const input = value as Record<string, unknown>;
  for (const { key } of locationHazards) {
    if (isLocationHazardState(input[key])) result[key] = input[key];
  }
  return result;
}
