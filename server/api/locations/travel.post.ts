import {
  createError,
  defineEventHandler,
  getHeader,
  readRawBody,
  setHeader,
} from "h3";
import { readLocationSearch } from "../../../shared/utils/location-search";
import { isValidLocationCoordinates } from "../../../shared/utils/location-coordinates";
import { isTravelMode } from "../../../shared/utils/travel-mode";
import { buildLocationSearchFilter } from "../../utils/location-search-filter";
import { getDb } from "../../utils/mongodb.js";
import {
  estimateTravelTimes,
  fetchTravelMatrix,
} from "../../utils/travel-time";
import {
  buildProjection,
  buildRatingFieldsStage,
  normalizeWarnings,
} from "../locations.get";

// A broad search must not silently sort only the first page or an arbitrary subset.
const MAX_LOCATIONS = 1200;
type Budget = { _id: string; calls: number };

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "private, no-store");
  const key = process.env.OPENROUTESERVICE_API_KEY?.trim();
  if (!key || !useRuntimeConfig(event).public.travelTimesEnabled) {
    throw createError({
      statusCode: 503,
      statusMessage: "Travel time estimates are not available.",
    });
  }
  if (
    getHeader(event, "content-type")?.split(";")[0]?.trim() !==
      "application/json" ||
    getHeader(event, "sec-fetch-site") === "cross-site"
  ) {
    throw createError({
      statusCode: 415,
      statusMessage: "A same-site JSON request is required.",
    });
  }
  const maxBytes = 4096;
  if (Number(getHeader(event, "content-length")) > maxBytes) {
    throw createError({
      statusCode: 413,
      statusMessage: "Travel time request is too large.",
    });
  }
  const rawBody = await readRawBody(event);
  if (!rawBody || Buffer.byteLength(rawBody) > maxBytes) {
    throw createError({
      statusCode: rawBody ? 413 : 400,
      statusMessage: "Invalid travel time request.",
    });
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    throw createError({
      statusCode: 400,
      statusMessage: "Invalid travel time request.",
    });
  }
  const origin = body?.origin as {
    latitude?: number;
    longitude?: number;
  } | null;
  const mode = body?.mode;
  if (
    !origin ||
    typeof origin !== "object" ||
    !isValidLocationCoordinates(origin) ||
    !isTravelMode(mode)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: "Choose a starting point and travel mode.",
    });
  }
  // Accept the existing non-spatial search filters. Never apply the map's
  // viewport or radius to this list or add the private origin to its URL.
  const primitive = (value: unknown) =>
    typeof value === "string" || typeof value === "number";
  const safeFilters =
    body.filters && typeof body.filters === "object"
      ? Object.fromEntries(
          Object.entries(body.filters).filter(
            ([, value]) =>
              primitive(value) ||
              (Array.isArray(value) && value.every(primitive)),
          ),
        )
      : {};
  const filters = readLocationSearch(safeFilters).filters;
  const db = await getDb();
  const raw = await db
    .collection("locations")
    .aggregate([
      { $match: buildLocationSearchFilter(filters) },
      buildRatingFieldsStage(),
      ...(filters.minRating === undefined
        ? []
        : [{ $match: { averageRating: { $gte: filters.minRating } } }]),
      { $sort: { name: 1, _id: 1 } },
      { $limit: MAX_LOCATIONS + 1 },
      {
        $project: {
          ...buildProjection({ compact: true }),
          photos: { $slice: [{ $ifNull: ["$photos", []] }, 1] },
        },
      },
    ])
    .toArray();
  if (raw.length > MAX_LOCATIONS) {
    throw createError({
      statusCode: 422,
      statusMessage:
        "Too many results for travel times. Narrow your search and try again.",
    });
  }

  return {
    items: await estimateTravelTimes(
      normalizeWarnings(raw, false),
      origin,
      mode,
      async (profile, coordinates) => {
        // A shared cap protects the hosted quota without storing origins or IPs.
        const calls = await db
          .collection<Budget>("travelMatrixBudget")
          .findOneAndUpdate(
            { _id: new Date().toISOString().slice(0, 10) },
            { $inc: { calls: 1 } },
            { upsert: true, returnDocument: "after" },
          );
        if (!calls || calls.calls > 400) {
          throw createError({
            statusCode: 429,
            statusMessage:
              "Travel time estimates reached today's limit. Try again tomorrow.",
          });
        }
        try {
          return await fetchTravelMatrix(key, profile, coordinates);
        } catch {
          throw createError({
            statusCode: 502,
            statusMessage:
              "Could not calculate travel times. Try again shortly.",
          });
        }
      },
    ),
  };
});
