import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import { transformSync } from "esbuild";
import { createRequire } from "node:module";
import searchModule from "../shared/utils/location-search.ts";
import filterModule from "../server/utils/location-search-filter.ts";
const { readLocationSearch, writeLocationSearch } = searchModule;
const { buildLocationSearchFilter } = filterModule;

// Evaluate the Mongo match operators used by the filter against representative
// published records, including the array/missing-field behavior that caused #26.
function values(record, path) {
  return path
    .split(".")
    .reduce(
      (items, key) =>
        items.flatMap((item) =>
          Array.isArray(item)
            ? item.map((value) => value?.[key])
            : [item?.[key]],
        ),
      [record],
    )
    .flat();
}
function matches(record, clause) {
  return Object.entries(clause).every(([key, expected]) => {
    if (key === "$and")
      return expected.every((value) => matches(record, value));
    if (key === "$or") return expected.some((value) => matches(record, value));
    if (key === "$nor")
      return !expected.some((value) => matches(record, value));
    if (key === "$expr") return expected.$eq[0] === expected.$eq[1];
    const actual = values(record, key);
    if (expected instanceof RegExp)
      return actual.some(
        (value) => typeof value === "string" && expected.test(value),
      );
    if (expected && typeof expected === "object" && !Array.isArray(expected))
      return Object.entries(expected).every(([op, value]) => {
        if (op === "$in") return actual.some((item) => value.includes(item));
        if (op === "$nin") return actual.every((item) => !value.includes(item));
        if (op === "$ne")
          return (
            actual.every((item) => item !== value) &&
            !(Array.isArray(value) && !value.length && !actual.length)
          );
        if (op === "$exists")
          return actual.some((item) => item !== undefined) === value;
        throw new Error(`Unsupported operator ${op}`);
      });
    return actual.includes(expected);
  });
}
const area = (overrides = {}) => ({
  status: "published",
  name: "Park",
  type: ["park"],
  characteristics: [],
  coordinatePoints: [],
  ...overrides,
});
const result = (query, record) =>
  matches(record, buildLocationSearchFilter(readLocationSearch(query).filters));

test("negative attributes exclude missing/unknown data and respect explicit values over legacy positives", () => {
  for (const [key, tag] of [
    ["fenced", "fenced"],
    ["swimming", "swimming water"],
    ["wheelchairAccessible", "wheelchair accessible"],
  ]) {
    assert.equal(result({ [key]: "no" }, area()), false);
    assert.equal(
      result({ [key]: "yes" }, area({ characteristics: [tag] })),
      true,
    );
    assert.equal(
      result(
        { [key]: "yes" },
        area({ characteristics: [tag], attributes: { [key]: "unknown" } }),
      ),
      false,
    );
    assert.equal(
      result({ [key]: "unknown" }, area({ attributes: { [key]: "unknown" } })),
      true,
    );
    assert.equal(
      result(
        { [key]: "no" },
        area({ attributes: { [key]: "no" }, characteristics: [tag] }),
      ),
      true,
    );
    assert.equal(
      result(
        { [key]: "yes" },
        area({ attributes: { [key]: "no" }, characteristics: [tag] }),
      ),
      false,
    );
  }
  assert.equal(
    result(
      { offLeash: "everywhere" },
      area({ characteristics: ["off-leash area"] }),
    ),
    false,
  );
  assert.equal(
    result(
      { offLeash: "partial" },
      area({ characteristics: ["off-leash area"] }),
    ),
    true,
  );
  assert.equal(result({ offLeash: "not-allowed" }, area()), false);
  assert.equal(
    result(
      { offLeash: "not-allowed" },
      area({ attributes: { offLeash: "not-allowed" } }),
    ),
    true,
  );
});

test("facilities, parking and hazards require recorded positive evidence; legacy exclusion cannot imply no", () => {
  assert.equal(result({ parking: "yes" }, area()), false);
  assert.equal(
    result(
      { parking: "yes" },
      area({ coordinatePoints: [{ kind: "parking" }] }),
    ),
    true,
  );
  assert.equal(
    result(
      { facility: ["cafe", "toilet"] },
      area({ coordinatePoints: [{ kind: "cafe" }] }),
    ),
    false,
  );
  assert.equal(
    result(
      { facility: ["cafe", "toilet"] },
      area({
        characteristics: ["food and drink"],
        coordinatePoints: [{ kind: "toilet" }],
      }),
    ),
    true,
  );
  assert.equal(result({ hazard: "cyclists nearby" }, area()), false);
  assert.equal(
    result(
      { hazard: "cyclists nearby" },
      area({ warnings: ["cyclists nearby"] }),
    ),
    true,
  );
  assert.equal(result({ excludeCharacteristic: "fenced" }, area()), false);
  assert.equal(
    result(
      { excludeCharacteristic: "fenced" },
      area({ attributes: { fenced: "no" } }),
    ),
    true,
  );
  assert.equal(
    result({ excludeCharacteristic: "food and drink" }, area()),
    false,
  );
});

test("off-leash states combine as alternatives and preserve old single-choice URLs", () => {
  const everywhere = area({ attributes: { offLeash: "everywhere" } });
  const partial = area({ characteristics: ["off-leash area"] });
  const query = { offLeash: ["partial", "everywhere"] };
  assert.equal(result({ offLeash: "partial" }, everywhere), false);
  assert.equal(result(query, everywhere), true);
  assert.equal(result(query, partial), true);
  assert.equal(result(query, area()), false);
  assert.equal(result({ offLeash: ["partial", "unknown"] }, area()), true);
  assert.deepEqual(
    readLocationSearch(writeLocationSearch(readLocationSearch(query))).filters
      .offLeash,
    query.offLeash,
  );
});

test("avoiding both horses and bike trails omits either recorded activity, not unknowns or ordinary cyclists", () => {
  const query = { avoid: ["horses", "bike-trails", "unknown-choice"] };
  assert.deepEqual(readLocationSearch(query).filters.avoid, [
    "horses",
    "bike-trails",
  ]);
  for (const tag of ["horse trails", "mountain bike trails", "bmx track"])
    assert.equal(result(query, area({ characteristics: [tag] })), false);
  assert.equal(result(query, area({ warnings: ["horses nearby"] })), false);
  assert.equal(result(query, area({ warnings: ["cyclists nearby"] })), true);
  assert.equal(result(query, area({ characteristics: undefined })), true);
  assert.equal(result({ excludeCharacteristic: "horse trails" }, area()), true);
  assert.equal(
    result(
      { excludeCharacteristic: "horse trails" },
      area({ characteristics: ["horse trails"] }),
    ),
    false,
  );
});

test("all hazard filters exclude unknowns when selecting presence or confirmed absence", () => {
  for (const [key, record] of [
    ["horse trails", area({ characteristics: ["horse trails"] })],
    ["mountain bike trails", area({ warnings: ["bmx track"] })],
    ["cyclists nearby", area({ warnings: ["cyclists nearby"] })],
    ["livestock nearby", area({ coordinatePoints: [{ kind: "livestock" }] })],
    ["muddy after rain", area({ warnings: ["muddy after rain"] })],
    ["traffic nearby", area({ warnings: ["traffic nearby"] })],
    ["hazard", area({ coordinatePoints: [{ kind: "hazard" }] })],
  ]) {
    const matchesState = (state, data) =>
      result({ hazardState: `${key}:${state}` }, data);
    assert.equal(matchesState("yes", record), true, key);
    assert.equal(matchesState("no", record), false, key);
    assert.equal(matchesState("yes", area()), false, key);
    assert.equal(matchesState("no", area()), false, key);
    assert.equal(result({}, area()), true, key);
    for (const state of ["yes", "no", "unknown"]) {
      const attributes = { hazards: { [key]: state } };
      const explicit = area({ attributes });
      const withEvidence = { ...record, attributes };
      for (const filter of ["yes", "no"]) {
        assert.equal(matchesState(filter, explicit), filter === state, key);
        assert.equal(
          matchesState(filter, withEvidence),
          filter === "yes" && state === "yes",
          key,
        );
      }
      assert.equal(result({}, withEvidence), true, key);
    }
  }
  const filters = readLocationSearch({
    hazardState: [
      "fake:no",
      "traffic nearby:no",
      "horse trails:unknown",
      "traffic nearby:yes",
    ],
  });
  assert.deepEqual(filters.filters.hazardState, ["traffic nearby:no"]);
  assert.equal(
    readLocationSearch({ hazardState: "horse trails:unknown" }).filters
      .hazardState,
    undefined,
  );
  assert.deepEqual(readLocationSearch(writeLocationSearch(filters)), filters);
  assert.equal(
    result(
      writeLocationSearch(filters),
      area({ attributes: { hazards: { "traffic nearby": "no" } } }),
    ),
    true,
  );
  assert.equal(result(writeLocationSearch(filters), area()), false);
});

test("a conflicting marker excludes a location even when its other hazard matches", () => {
  const hazards = { "livestock nearby": "no", "horse trails": "no" };
  const clean = area({
    attributes: { hazards },
    coordinatePoints: [{ kind: "parking" }],
  });
  const marked = {
    ...clean,
    coordinatePoints: [...clean.coordinatePoints, { kind: "livestock" }],
  };
  const query = { hazardState: ["horse trails:no", "livestock nearby:no"] };
  assert.equal(result(query, clean), true);
  assert.equal(result(query, marked), false);
  assert.equal(result({ hazardState: "horse trails:no" }, marked), true);
});

test("search matches names and geographical areas literally, combining all filters", () => {
  assert.equal(
    result({ q: "North Holland" }, area({ province: "North Holland" })),
    true,
  );
  assert.equal(result({ q: ".*" }, area()), false);
  assert.equal(
    result(
      { q: "Park", fenced: "yes", parking: "yes" },
      area({
        attributes: { fenced: "yes" },
        coordinatePoints: [{ kind: "parking" }],
      }),
    ),
    true,
  );
  assert.equal(result({ q: "Park" }, area({ status: "pending" })), false);
});

test("URL mode switching and reload preserve query, filters, spatial scope and detail intent", () => {
  const initial = readLocationSearch({
    q: "Dunes",
    fenced: "no",
    facility: ["cafe", "toilet"],
    minRating: "4",
    lat: "52",
    lng: "4",
    radiusKm: "10",
    west: "3",
    east: "5",
    south: "51",
    north: "53",
    mode: "map",
  });
  const url = writeLocationSearch(
    { ...initial, mode: "list" },
    { location: "dunes", profile: "true" },
  );
  assert.deepEqual(readLocationSearch(url), { ...initial, mode: "list" });
  assert.equal(url.location, "dunes");
  assert.equal(url.profile, "true");
  assert.deepEqual(
    readLocationSearch(
      writeLocationSearch({ ...readLocationSearch(url), mode: "map" }),
    ),
    initial,
  );
});

test("stale and malformed URL values are normalized without creating a zero-degree distance search", () => {
  assert.deepEqual(
    readLocationSearch({
      fenced: "false",
      type: ["park", "obsolete"],
      facility: "unknown",
      minRating: "99",
      lat: null,
      lng: "",
      radiusKm: "10",
      mode: "obsolete",
      south: "53",
      north: "51",
      west: "1",
      east: "5",
    }),
    { filters: { type: ["park"] }, bounds: undefined, mode: "map" },
  );
  assert.equal(
    readLocationSearch({ lat: "91", lng: "4", radiusKm: "10" }).filters.lat,
    undefined,
  );
  assert.equal(
    readLocationSearch({ lat: "0", lng: "0", radiusKm: "5" }).filters.lat,
    0,
  );
});

const require = createRequire(import.meta.url);
async function api(query, items = []) {
  const pipelines = [];
  const source = await fs.readFile("server/api/locations.get.ts", "utf8");
  const code = transformSync(source, { loader: "ts", format: "cjs" }).code;
  const module = { exports: {} };
  new Function("require", "module", code)((name) => {
    if (name === "h3")
      return {
        defineEventHandler: (value) => value,
        getQuery: () => query,
        setHeader() {},
      };
    if (name.endsWith("mongodb.js"))
      return {
        getDb: async () => ({
          collection: () => ({
            aggregate: (pipeline) => ({
              toArray: async () => {
                pipelines.push(pipeline);
                return pipeline.at(-1)?.$count
                  ? [{ total: items.length }]
                  : items;
              },
            }),
          }),
        }),
      };
    if (name === "#shared/utils/location-search") return searchModule;
    if (name.endsWith("location-search-filter")) return filterModule;
    if (name === "#shared/utils/location-contract")
      return { normalizeAreaAttributes: () => ({}) };
    return require(
      name === "../utils/location-warnings.js"
        ? "../server/utils/location-warnings.js"
        : name,
    );
  }, module);
  const response = await module.exports.default({});
  return { response, pipelines };
}

test("API intersects distance and viewport, excludes unrated results, and keeps list pagination", async () => {
  const { pipelines, response } = await api({
    lat: "52",
    lng: "4",
    radiusKm: "10",
    west: "3",
    east: "5",
    south: "51",
    north: "53",
    minRating: "4",
    limit: "20",
  });
  assert.equal(pipelines.length, 2);
  assert.equal(pipelines[0][0].$geoNear.maxDistance, 10000);
  assert.ok(pipelines[0][0].$geoNear.query.$and);
  assert.deepEqual(
    pipelines[0].find((stage) => stage.$match?.averageRating),
    { $match: { averageRating: { $gte: 4 } } },
  );
  assert.equal(response.limit, 20);
  assert.equal(response.nextCursor, null);
  const map = await api({
    viewport: "true",
    west: "3",
    east: "5",
    south: "51",
    north: "53",
  });
  assert.equal(map.pipelines.length, 1);
  assert.ok(map.pipelines[0][0].$match.$and[1].location);
  const malformed = await api({
    lat: "",
    lng: null,
    radiusKm: "10",
    west: "",
    east: "5",
    south: "51",
    north: "53",
  });
  assert.ok(malformed.pipelines[0][0].$match);
});

test("list distance keeps all matches, puts distance first in sort and cursor, and retains unsited items", async () => {
  const { ObjectId } = require("mongodb");
  const params = {
    mode: "list",
    lat: "52",
    lng: "4",
    radiusKm: "1",
    west: "3",
    east: "5",
    south: "51",
    north: "53",
    q: "Park",
    limit: "1",
  };
  const make = (distanceSort) => ({
    _id: new ObjectId(),
    name: "Park",
    distanceSort,
  });
  const nearby = make(900);
  const far = make(79_200);
  const unsited = make(21_000_000);
  const first = await api(params, [nearby, far, unsited]);
  const [results, count] = first.pipelines;
  assert.deepEqual(results[0].$match.status, "published");
  assert.ok(!results.some((stage) => stage.$geoNear));
  assert.ok(!count.some((stage) => stage.$set?.distanceSort));
  assert.equal(first.response.total, 3);
  assert.equal(first.response.items[0].distanceMeters, 900);
  assert.equal(first.response.items[0].distanceSort, undefined);
  assert.equal(
    Object.keys(results.find((stage) => stage.$sort).$sort)[0],
    "distanceSort",
  );
  const cursor = JSON.parse(
    Buffer.from(first.response.nextCursor, "base64url").toString("utf8"),
  );
  assert.equal(cursor.distanceSort, 900);
  const next = await api({ ...params, cursor: first.response.nextCursor }, [
    far,
    unsited,
  ]);
  assert.deepEqual(
    next.pipelines[0].find((stage) => stage.$match?.$expr).$match.$expr.$or[0],
    { $and: [{ $gt: ["$distanceSort", 900] }] },
  );
  assert.equal(next.response.items[0].distanceMeters, 79_200);
  const last = await api(params, [unsited]);
  assert.equal(last.response.items[0].distanceMeters, undefined);
});

test("list requests ignore remembered map bounds and keep pagination stable across viewport/mode changes", async () => {
  const { parse, compileScript } = await import("@vue/compiler-sfc");
  const { computed, ref } = await import("vue");
  const source = await fs.readFile(
    "app/components/location/LocationExplorer.vue",
    "utf8",
  );
  const { descriptor } = parse(source);
  const script = compileScript(descriptor, { id: "search-list-query" });
  const declaration = script.scriptSetupAst
    .flatMap((node) => node.declarations ?? [])
    .find((node) => node.id.name === "locationsQuery");
  const expression = descriptor.scriptSetup.content.slice(
    declaration.init.start,
    declaration.init.end,
  );
  const code = transformSync(`module.exports = ${expression}`, {
    loader: "ts",
    format: "cjs",
  }).code;
  const route = ref({
    mode: "map",
    q: "Dunes",
    parking: "yes",
    minRating: "4",
    lat: "52",
    lng: "4",
    radiusKm: "10",
    west: "3",
    east: "5",
    south: "51",
    north: "53",
  });
  const activeFilters = computed(() => readLocationSearch(route.value).filters);
  const module = { exports: {} };
  new Function("module", "computed", "activeFilters", code)(
    module,
    computed,
    activeFilters,
  );
  const query = module.exports;
  const original = query.value;
  assert.deepEqual(original, {
    limit: 20,
    mode: "list",
    q: "Dunes",
    parking: "yes",
    minRating: 4,
    lat: 52,
    lng: 4,
  });
  route.value = { ...route.value, mode: "list", west: "-10", east: "-9" };
  assert.equal(query.value, original);
  route.value = { ...route.value, mode: "map", west: "-8", east: "-7" };
  assert.equal(query.value, original);
  route.value = { ...route.value, radiusKm: "25" };
  assert.equal(query.value, original);
  assert.equal(query.value.radiusKm, undefined);
  route.value = { ...route.value, lat: "53" };
  assert.notEqual(query.value, original);
  assert.equal(query.value.west, undefined);
});
