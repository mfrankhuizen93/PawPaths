import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { transformSync } from "esbuild";
import coordinates from "../shared/utils/location-coordinates.ts";
import search from "../shared/utils/location-search.ts";
import travelMode from "../shared/utils/travel-mode.ts";
import travelTime from "../server/utils/travel-time.ts";
import searchFilter from "../server/utils/location-search-filter.ts";

const source = await fs.readFile("server/api/locations/travel.post.ts", "utf8");
const { code } = transformSync(source, { loader: "ts", format: "cjs" });

function setup({
  key = "test-key",
  enabled = true,
  count = 25,
  calls = 0,
  outage = false,
} = {}) {
  const events = { pipeline: null, request: null, headers: {} };
  const input = {
    mode: "car",
    origin: { latitude: 52.300484, longitude: 4.900489 },
    filters: {
      q: "Park",
      parking: "yes",
      minRating: 4,
      lat: 51,
      lng: 5,
      radiusKm: 10,
      west: 4,
      south: 51,
      east: 5,
      north: 52,
    },
  };
  const lookup = (name) => {
    if (name === "h3")
      return {
        createError: (details) =>
          Object.assign(new Error(details.statusMessage), details),
        defineEventHandler: (fn) => fn,
        getHeader: (event, name) =>
          name === "content-type"
            ? (event.contentType ?? "application/json")
            : name === "sec-fetch-site"
              ? event.site
              : event.length,
        readRawBody: async (event) => event.body ?? JSON.stringify(input),
        setHeader: (_event, key, value) => (events.headers[key] = value),
      };
    if (name.endsWith("/mongodb.js"))
      return {
        getDb: async () => ({
          collection: () => ({
            aggregate: (pipeline) => {
              events.pipeline = pipeline;
              return {
                toArray: async () =>
                  Array.from({ length: count }, (_, i) => ({
                    id: String(i),
                    latitude: 52,
                    longitude: 4 + i / 100,
                  })),
              };
            },
            findOneAndUpdate: async () => ({ calls: ++calls }),
          }),
        }),
      };
    if (name.endsWith("/location-search")) return search;
    if (name.endsWith("/location-coordinates")) return coordinates;
    if (name.endsWith("/travel-mode")) return travelMode;
    if (name.endsWith("/location-search-filter")) return searchFilter;
    if (name.endsWith("/travel-time"))
      return {
        ...travelTime,
        fetchTravelMatrix: async (_key, mode, locations) => {
          events.request = { mode, locations };
          if (outage)
            throw new Error("provider token must not reach the client");
          return Array.from(
            { length: locations.length - 1 },
            (_, i) => 600 - i,
          );
        },
      };
    if (name === "../locations.get")
      return {
        buildProjection: () => ({}),
        buildRatingFieldsStage: () => ({ $set: { averageRating: null } }),
        normalizeWarnings: (items) => items,
      };
    throw new Error(`Unexpected dependency: ${name}`);
  };
  const module = { exports: {} };
  new Function("require", "module", "process", "useRuntimeConfig", code)(
    lookup,
    module,
    { env: { OPENROUTESERVICE_API_KEY: key } },
    () => ({ public: { travelTimesEnabled: enabled } }),
  );
  return { request: module.exports.default, events };
}

test("travel endpoint ranks beyond the initial page and keeps ordinary filters", async () => {
  const api = setup();
  const result = await api.request({});
  assert.equal(result.items.length, 25);
  assert.equal(result.items[0].id, "24");
  assert.deepEqual(api.events.request, {
    mode: "car",
    locations: [
      [4.9, 52.3],
      ...Array.from({ length: 25 }, (_, i) => [4 + i / 100, 52]),
    ],
  });
  assert.equal(api.events.headers["Cache-Control"], "private, no-store");
  assert.ok(api.events.pipeline[0].$match.status);
  assert.match(JSON.stringify(api.events.pipeline), /coordinatePoints.kind/);
  assert.deepEqual(api.events.pipeline[2], {
    $match: { averageRating: { $gte: 4 } },
  });
  assert.ok(api.events.pipeline.every((stage) => !stage.$geoNear));
});

test("travel endpoint fails explicitly for disabled, bad, or oversized requests", async () => {
  await assert.rejects(setup({ key: "" }).request({}), { statusCode: 503 });
  await assert.rejects(setup({ enabled: false }).request({}), {
    statusCode: 503,
  });
  await assert.rejects(setup().request({ body: "{" }), { statusCode: 400 });
  await assert.rejects(setup().request({ site: "cross-site" }), {
    statusCode: 415,
  });
  await assert.rejects(setup().request({ contentType: "text/plain" }), {
    statusCode: 415,
  });
  await assert.rejects(
    setup().request({
      body: JSON.stringify({
        origin: { latitude: 0, longitude: 200 },
        mode: "car",
      }),
    }),
    { statusCode: 400 },
  );
  await assert.rejects(setup().request({ length: 10_000 }), {
    statusCode: 413,
  });
  const wide = setup({ count: 1201 });
  await assert.rejects(wide.request({}), { statusCode: 422 });
  assert.equal(wide.events.request, null);
});

test("travel endpoint enforces the daily budget and hides provider details on failure", async () => {
  const limited = setup({ calls: 400 });
  await assert.rejects(limited.request({}), { statusCode: 429 });
  assert.equal(limited.events.request, null);
  await assert.rejects(setup({ outage: true }).request({}), {
    statusCode: 502,
    message: "Could not calculate travel times. Try again shortly.",
  });
});
