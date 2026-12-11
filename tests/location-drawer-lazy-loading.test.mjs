import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

test("keeps the location drawer shell eager while lazy-loading heavy drawer content", async () => {
  const page = await fs.readFile("app/components/location/LocationExplorer.vue", "utf8");

  assert.match(
    page,
    /import AppDrawer from "~\/components\/drawer\/AppDrawer\.vue";/,
  );
  assert.match(page, /<AppDrawer\b/);
  assert.doesNotMatch(page, /<LazyAppDrawer\b/);

  assert.match(page, /<LazyAppLocationForm\b/);
  assert.match(page, /<LazyLocationAddDrawer\b/);
});

test("both search and direct area URLs render the shared explorer", async () => {
  for (const path of ["app/pages/search.vue", "app/pages/location/[slug].vue"]) {
    const source = await fs.readFile(path, "utf8");
    assert.match(source, /<LocationExplorer\s*\/>/);
    assert.doesNotMatch(source, /navigateTo\(/);
  }
});

test("Discover keeps the shared location drawer for legacy location links", async () => {
  const home = await fs.readFile("app/pages/index.vue", "utf8");
  assert.match(home, /<LazyLocationExplorer v-if="route.query.location"/);
  assert.match(home, /<LocationDiscover v-else/);
});
