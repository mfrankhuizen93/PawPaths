import assert from "node:assert/strict";
import { chromium } from "playwright";

// Browser fixture: no live routing service, geolocation, account, or database access.
const baseURL = process.env.PAWPATHS_TEST_URL || "http://127.0.0.1:3110";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
    : {}),
});
const places = [
  {
    id: "local",
    slug: "local",
    name: "Nearby park",
    type: ["park"],
    characteristics: [],
    photos: [],
  },
  {
    id: "remote",
    slug: "remote",
    name: "Remote park",
    type: ["park"],
    characteristics: [],
    photos: [],
  },
  {
    id: "unknown",
    slug: "unknown",
    name: "Unknown-time park",
    type: ["park"],
    characteristics: [],
    photos: [],
  },
];
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    page.setDefaultTimeout(12_000);
    const requests = [];
    let fail = width === 390;
    const profile = {
      id: "fixture-user",
      name: "Fixture User",
      email: "fixture@example.com",
      emailVerified: true,
      role: "user",
      navigationAppPreference: "device",
      travelMode: "car",
      createdAt: "2026-01-01",
      updatedAt: "2026-01-01",
    };
    let savedMode;
    await page.route("**/api/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === "/api/auth/update-user") {
        assert.equal(req.method(), "POST");
        return route.fulfill({ json: { status: true } });
      }
      if (url.pathname === "/api/auth/profile") {
        if (req.method() === "PATCH") {
          savedMode = req.postDataJSON().travelMode;
          profile.travelMode = savedMode;
        }
        return route.fulfill({ json: { user: profile } });
      }
      if (url.pathname === "/api/locations/travel") {
        assert.equal(req.method(), "POST");
        requests.push({ ...req.postDataJSON() });
        if (fail) {
          fail = false;
          return route.fulfill({ status: 502, json: { statusCode: 502 } });
        }
        return route.fulfill({
          json: {
            items: [
              { ...places[1], travelSeconds: 330 },
              { ...places[0], travelSeconds: 1090 },
              { ...places[2], travelSeconds: null },
            ],
          },
        });
      }
      if (url.pathname === "/api/locations")
        return route.fulfill({
          json: {
            items: places,
            total: places.length,
            limit: 20,
            nextCursor: null,
            metadata: {},
          },
        });
      if (url.pathname === "/api/geo/search")
        return route.fulfill({
          json: [
            {
              id: "ams",
              label: "Amsterdam, Netherlands",
              latitude: 52.300123,
              longitude: 4.900129,
            },
          ],
        });
      return route.fulfill({ json: null });
    });
    await page.goto(`${baseURL}/account/reset`);
    await page.waitForFunction(
      () =>
        document.querySelector("#__nuxt")?.__vue_app__?.config.globalProperties
          .$nuxt?.isHydrating === false,
    );
    const goto = async (url) =>
      page.evaluate(
        (path) =>
          document
            .querySelector("#__nuxt")
            .__vue_app__.config.globalProperties.$nuxt.$router.push(path),
        url,
      );
    if (width === 1440) {
      await page.evaluate((user) => {
        const app =
          document.querySelector("#__nuxt").__vue_app__.config.globalProperties
            .$nuxt;
        app.payload.state["$sauth:user"] = user;
        app.payload.state["$sauth:is-loaded"] = true;
      }, profile);
      await goto("/profile");
      await page
        .getByRole("combobox", { name: "Preferred travel mode" })
        .click();
      await page.getByRole("option", { name: "Bike", exact: true }).click();
      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/auth/profile") &&
            response.request().method() === "PATCH",
        ),
        page.getByRole("button", { name: "Save profile", exact: true }).click(),
      ]);
      await page.getByText("Profile saved", { exact: true }).waitFor();
      assert.equal(savedMode, "bike");
    }
    await goto("/search?mode=list&q=Park&lat=51&lng=5&radiusKm=10");
    await page.getByRole("button", { name: "Sort by travel time" }).click();
    const dialog = page.getByRole("dialog", { name: "Fastest to reach" });
    await dialog
      .getByPlaceholder("Search for a starting place")
      .fill("Amsterdam");
    await dialog
      .getByRole("button", { name: "Amsterdam, Netherlands" })
      .click();
    if (width === 390) {
      await page
        .getByText(
          "Travel time estimates are unavailable. Showing the regular results.",
        )
        .waitFor();
      await page.getByRole("button", { name: "Retry travel times" }).click();
    }
    await page.getByText("About 6 min away").waitFor();
    assert.deepEqual(requests.at(-1), {
      origin: { latitude: 52.3, longitude: 4.9 },
      mode: width === 1440 ? "bike" : "car",
      filters: { q: "Park" },
    });
    const results = page
      .getByRole("region", { name: "Search results" })
      .getByRole("link");
    assert.deepEqual(
      await results.evaluateAll((links) =>
        links.map((link) => link.getAttribute("aria-label")),
      ),
      [
        "View details for Remote park",
        "View details for Nearby park",
        "View details for Unknown-time park",
      ],
    );
    assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), {
      mode: "list",
      q: "Park",
      lat: "51",
      lng: "5",
      radiusKm: "10",
    });
    await page.getByRole("button", { name: "Clear sort", exact: true }).click();
    assert.equal(
      await results.first().getAttribute("aria-label"),
      "View details for Nearby park",
    );
    await page.close();
    console.log(`Travel time and profile fixture passed at ${width}px`);
  }
} finally {
  await browser.close();
}
