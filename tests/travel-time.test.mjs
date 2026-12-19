import assert from "node:assert/strict";
import test from "node:test";
import travelMode from "../shared/utils/travel-mode.ts";
import travelTime from "../server/utils/travel-time.ts";

const place = (id, longitude, coordinatePoints = []) => ({
  id,
  latitude: longitude == null ? null : 52,
  longitude,
  coordinatePoints,
});

test("saved transport defaults to car and accepts only known modes", () => {
  for (const input of [undefined, null, false, "taxi"]) {
    assert.equal(travelMode.normalizeTravelMode(input), "car");
  }
  assert.equal(travelMode.normalizeTravelMode("bike"), "bike");
  assert.equal(travelMode.normalizeTravelMode("walk"), "walk");
});

test("sorts the entire batch by route seconds, with unreachable and missing points last", async () => {
  const items = [
    place("missing", null),
    ...Array.from({ length: 28 }, (_, i) => place(String(i), 4 + i / 100)),
    place("shared", 4.27),
  ];
  const result = await travelTime.estimateTravelTimes(
    items,
    { latitude: 52.444234, longitude: 4.123866 },
    "bike",
    async (mode, points) => {
      assert.equal(mode, "bike");
      assert.deepEqual(points[0], [4.124, 52.444]);
      assert.equal(points.length, 29);
      return Array.from({ length: 28 }, (_, i) =>
        i === 4 ? null : 650 - i * 10,
      );
    },
  );
  assert.equal(result.length, items.length);
  assert.deepEqual(
    result.slice(0, 3).map(({ id }) => id),
    ["27", "shared", "26"],
  );
  assert.deepEqual(
    result.slice(-2).map(({ id, travelSeconds }) => [id, travelSeconds]),
    [
      ["missing", null],
      ["4", null],
    ],
  );
});

test("car uses parking, bike and walking use the entrance, then general location", () => {
  const points = [
    { kind: "entrance", latitude: 52, longitude: 4.2 },
    { kind: "parking", latitude: 52, longitude: 4.3 },
  ];
  const location = place("park", 4.0, points);
  assert.equal(travelTime.travelDestination(location, "car").longitude, 4.3);
  assert.equal(travelTime.travelDestination(location, "walk").longitude, 4.2);
  assert.equal(travelTime.travelDestination(location, "bike").longitude, 4.2);
  assert.equal(
    travelTime.travelDestination(place("fallback", 4.1), "car").longitude,
    4.1,
  );
});

test("hosted API receives only origin and destinations and never fabricates a duration", async () => {
  const response = await travelTime.fetchTravelMatrix(
    "fixture-key",
    "walk",
    [
      [4.12, 52.12],
      [4.13, 52.13],
    ],
    async (url, options) => {
      assert.equal(
        url,
        "https://api.heigit.org/openrouteservice/v2/matrix/foot-walking",
      );
      assert.equal(options.headers.Authorization, "fixture-key");
      assert.deepEqual(JSON.parse(options.body), {
        locations: [
          [4.12, 52.12],
          [4.13, 52.13],
        ],
        sources: ["0"],
        destinations: ["1"],
        metrics: ["duration"],
      });
      return Response.json({ durations: [[null]] });
    },
  );
  assert.deepEqual(response, [null]);
  await assert.rejects(
    travelTime.fetchTravelMatrix(
      "fixture-key",
      "car",
      [
        [4.12, 52.12],
        [4.13, 52.13],
      ],
      async () => Response.json({ durations: [[1, 2]] }),
    ),
    /Invalid routing response/,
  );
});
