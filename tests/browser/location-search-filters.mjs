// Run against a local build; the browser intercepts all API requests.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseURL = process.env.PAWPATHS_TEST_URL || "http://127.0.0.1:3109";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
    : {}),
});
const places = [
  ["Far park", "everywhere", null, 85_000],
  ["Horse park", "partial", "horses", 400],
  ["Bike park", "everywhere", "bike-trails", 600],
  ["Nearby park", "partial", null, 900],
].map(([name, leash, activity, meters], id) => ({
  id: String(id),
  name,
  slug: name.toLowerCase().replace(" ", "-"),
  leash,
  activity,
  meters,
  country: "NL",
  city: "Amsterdam",
  reviews: [],
  photos: [],
}));

try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    page.setDefaultTimeout(12_000);
    const errors = [];
    let listQuery;
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/**", async (route) => {
      const url = new URL(route.request().url());
      assert.equal(route.request().method(), "GET");
      if (url.pathname === "/api/geo/search")
        return route.fulfill({
          json: [
            {
              id: "ams",
              label: "Amsterdam, Netherlands",
              latitude: 52.3,
              longitude: 4.9,
            },
          ],
        });
      if (url.pathname === "/api/auth/get-session")
        return route.fulfill({ json: null });
      if (url.pathname !== "/api/locations") return route.fulfill({ json: {} });
      listQuery = url.searchParams;
      const leash = listQuery
        .getAll("offLeash")
        .flatMap((value) => value.split(","));
      const avoid = listQuery
        .getAll("avoid")
        .flatMap((value) => value.split(","));
      let items = places.filter(
        (place) =>
          (!leash.length || leash.includes(place.leash)) &&
          !avoid.includes(place.activity),
      );
      if (listQuery.has("lat"))
        items = [...items].sort((a, b) => a.meters - b.meters);
      return route.fulfill({
        json: {
          items,
          total: items.length,
          limit: 20,
          nextCursor: null,
          metadata: {},
        },
      });
    });
    // Client navigation allows the actual search page's API calls to hit fixtures.
    await page.goto(`${baseURL}/account/reset`);
    await page.waitForFunction(
      () =>
        document.querySelector("#__nuxt")?.__vue_app__?.config.globalProperties
          .$nuxt?.isHydrating === false,
    );
    await page.evaluate(() =>
      document
        .querySelector("#__nuxt")
        .__vue_app__.config.globalProperties.$nuxt.$router.push(
          "/search?mode=list",
        ),
    );

    await page.getByRole("button", { name: "Filter locations" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    assert.equal(
      await filters
        .getByRole("button", { name: "Near me", exact: true })
        .count(),
      0,
    );
    const partial = filters.getByRole("button", {
      name: "Partly off-leash",
      exact: true,
    });
    const everywhere = filters.getByRole("button", {
      name: "Off-leash everywhere",
      exact: true,
    });
    const both = filters.getByRole("button", {
      name: "Off-leash in all or part",
      exact: true,
    });
    await partial.click();
    await filters.getByText("2 shown · 2 matching locations").waitFor();
    assert.equal(await everywhere.getAttribute("aria-pressed"), "false");
    await both.click();
    await filters.getByText("4 shown · 4 matching locations").waitFor();
    assert.equal(await everywhere.getAttribute("aria-pressed"), "true");
    await filters
      .getByRole("button", { name: "Horse trails / horses", exact: true })
      .click();
    await filters.getByText("3 shown · 3 matching locations").waitFor();
    await filters
      .getByRole("button", { name: "BMX / mountain bike trails", exact: true })
      .click();
    await filters.getByText("2 shown · 2 matching locations").waitFor();
    await page.keyboard.press("Escape");
    await filters.waitFor({ state: "hidden" });
    await page
      .getByRole("button", { name: "Sort locations", exact: true })
      .click();
    const sort = page.getByRole("dialog", { name: "Sort locations" });
    const area = sort.getByPlaceholder("Search address or place");
    await area.fill("Amsterdam");
    await sort.getByRole("button", { name: "Amsterdam, Netherlands" }).click();
    await sort.getByText(/Nearest first from/).waitFor();
    await page.keyboard.press("Escape");
    await sort.waitFor({ state: "hidden" });
    await page
      .getByText("2 locations shown · Nearest first", { exact: true })
      .waitFor();
    const results = page.getByRole("link", { name: /^View details for/ });
    await results.first().waitFor();
    assert.equal(
      await results.first().getAttribute("aria-label"),
      "View details for Nearby park",
    );
    assert.equal(
      await results.last().getAttribute("aria-label"),
      "View details for Far park",
    );
    assert.equal(listQuery.get("mode"), "list");
    assert.equal(listQuery.has("radiusKm"), false);
    assert.deepEqual(errors, []);
    console.log(`Filter and distance-sort flow passed at ${width}px`);
    await page.close();
  }
} finally {
  await browser.close();
}
