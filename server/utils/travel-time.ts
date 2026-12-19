import {
  isValidLocationCoordinates,
  type LocationCoordinates,
} from "../../shared/utils/location-coordinates";
import type { LocationListItem } from "../../shared/types/locations";
import type { TravelMode } from "../../shared/utils/travel-mode";

const profiles: Record<TravelMode, string> = {
  car: "driving-car",
  bike: "cycling-regular",
  walk: "foot-walking",
};

type CoordinatesPair = [longitude: number, latitude: number];

export function travelDestination(item: LocationListItem, mode: TravelMode) {
  const preferred =
    mode === "car" ? ["parking", "entrance"] : ["entrance", "parking"];
  for (const kind of preferred) {
    const point = item.coordinatePoints?.find(
      (candidate) =>
        candidate.kind === kind && isValidLocationCoordinates(candidate),
    );
    if (point) return point;
  }
  return isValidLocationCoordinates(item) ? item : undefined;
}

export function roundedTravelOrigin(
  origin: LocationCoordinates,
): LocationCoordinates {
  return {
    latitude: Math.round(origin.latitude * 1000) / 1000,
    longitude: Math.round(origin.longitude * 1000) / 1000,
  };
}

export async function estimateTravelTimes(
  items: LocationListItem[],
  origin: LocationCoordinates,
  mode: TravelMode,
  matrix: (mode: TravelMode, locations: CoordinatesPair[]) => Promise<unknown>,
) {
  const approximate = roundedTravelOrigin(origin);
  const locations: CoordinatesPair[] = [
    [approximate.longitude, approximate.latitude],
  ];
  const indexes = new Map<string, number>();
  const destinations = items.map((item) => {
    const point = travelDestination(item, mode);
    if (!point) return null;
    const pair: CoordinatesPair = [point.longitude, point.latitude];
    const key = pair.join(",");
    if (!indexes.has(key)) {
      indexes.set(key, locations.length - 1);
      locations.push(pair);
    }
    return indexes.get(key)!;
  });
  const result = locations.length > 1 ? await matrix(mode, locations) : [];
  if (!Array.isArray(result) || result.length !== locations.length - 1) {
    throw new Error("Invalid routing response.");
  }
  return items
    .map((item, index) => {
      const destination = destinations[index];
      const seconds = destination === null ? null : result[destination];
      return {
        ...item,
        travelSeconds:
          typeof seconds === "number" &&
          Number.isFinite(seconds) &&
          seconds >= 0
            ? seconds
            : null,
      };
    })
    .sort(
      (a, b) =>
        (a.travelSeconds ?? Infinity) - (b.travelSeconds ?? Infinity) || 0,
    );
}

export async function fetchTravelMatrix(
  key: string,
  mode: TravelMode,
  locations: CoordinatesPair[],
  request = fetch,
): Promise<unknown> {
  const response = await request(
    `https://api.heigit.org/openrouteservice/v2/matrix/${profiles[mode]}`,
    {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        locations,
        sources: ["0"],
        destinations: locations.slice(1).map((_, index) => String(index + 1)),
        metrics: ["duration"],
      }),
      signal: AbortSignal.timeout(12_000),
    },
  );
  if (!response.ok) throw new Error("Routing provider unavailable.");
  const result = (await response.json()) as { durations?: unknown[] };
  const durations = result.durations?.[0];
  if (!Array.isArray(durations) || durations.length !== locations.length - 1) {
    throw new Error("Invalid routing response.");
  }
  return durations;
}
