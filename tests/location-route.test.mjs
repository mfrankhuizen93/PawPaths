import assert from "node:assert/strict";
import test from "node:test";
import routePaths from "../shared/utils/location-route.ts";

test("a walking route link includes only the location and its stable route ID", () => {
  const location = {
    slug: "fixture-park",
    name: "Name may change",
    city: "Amsterdam",
  };
  const routeId = "groen & blauw #2";
  const path = routePaths.getWalkingRoutePath(location, routeId);
  const url = new URL(path, "https://pawpaths.example");
  assert.equal(url.pathname, "/location/fixture-park");
  assert.deepEqual([...url.searchParams], [["routeId", routeId]]);
  assert.equal(url.hash, "");
  assert.notEqual(path, routePaths.getWalkingRoutePath(location, "other"));
});
