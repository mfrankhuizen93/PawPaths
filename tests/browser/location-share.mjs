// Exercises the public location header in a read-only API fixture.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.PAWPATHS_TEST_URL || "http://127.0.0.1:3109";
const location = {
  id: "fixture-park",
  slug: "fixture-park",
  name: "Fixture park",
  city: "Amsterdam",
  country: "Netherlands",
  latitude: 52.3,
  longitude: 4.9,
  type: ["park"],
  characteristics: [],
  coordinatePoints: [],
  photos: [],
  reviews: [],
  warnings: [],
  routes: [],
};
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
    : {}),
});
try {
  for (const [width, locale] of [
    [320, "nl-NL"],
    [390, "nl-NL"],
    [1440, "en-US"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      locale,
      reducedMotion: "reduce",
    });
    const nl = locale === "nl-NL";
    const multipleDestinations = width === 390;
    const fixture = multipleDestinations
      ? {
          ...location,
          coordinatePoints: [
            { id: "p1", kind: "parking", latitude: 52.3, longitude: 4.9 },
            { id: "p2", kind: "entrance", latitude: 52.31, longitude: 4.91 },
          ],
        }
      : location;
    page.setDefaultTimeout(12_000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.shareMode = "native";
      window.shares = [];
      window.copies = [];
      Object.defineProperty(navigator, "share", {
        configurable: true,
        get() {
          if (window.shareMode === "copy" || window.shareMode === "manual")
            return undefined;
          return async (data) => {
            window.shares.push(data);
            if (window.shareMode === "cancel")
              throw new DOMException("Cancelled", "AbortError");
          };
        },
      });
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (url) => {
            if (window.shareMode === "manual")
              throw new Error("Clipboard unavailable");
            window.copies.push(url);
          },
        },
      });
    });
    await page.route("**/api/**", (request) => {
      assert.equal(request.request().method(), "GET");
      const path = new URL(request.request().url()).pathname;
      return request.fulfill({
        json:
          path === `/api/locations/${location.slug}`
            ? fixture
            : path === "/api/locations"
              ? { items: [fixture], total: 1, limit: 20, nextCursor: null }
              : path === "/api/auth/get-session"
                ? null
                : {},
      });
    });
    await page.goto(`${origin}/account/reset`);
    await page.waitForFunction(
      () =>
        document.querySelector("#__nuxt")?.__vue_app__?.config.globalProperties
          .$nuxt?.isHydrating === false,
    );
    await page.evaluate(() =>
      document
        .querySelector("#__nuxt")
        .__vue_app__.config.globalProperties.$nuxt.$router.push(
          "/location/fixture-park?mode=list&q=private-search-context",
        ),
    );
    const dialog = page.getByRole("dialog");
    const navigate = dialog.getByRole(
      multipleDestinations ? "button" : "link",
      {
        name: nl ? "Navigeer" : "Navigate",
        exact: true,
      },
    );
    const share = dialog.getByRole("button", {
      name: nl ? "Deel locatie" : "Share location",
      exact: true,
    });
    await share.waitFor();
    assert.equal((await share.textContent()).trim(), "");
    await share.scrollIntoViewIfNeeded();
    const [bounds, navBounds] = await Promise.all([
      share.boundingBox(),
      navigate.boundingBox(),
    ]);
    assert.ok(bounds && navBounds);
    assert.ok(Math.abs(bounds.height - navBounds.height) < 1, "same height");
    assert.ok(Math.abs(bounds.y - navBounds.y) < 1, "same top edge");
    assert.ok(Math.abs(bounds.width - bounds.height) < 1, "compact square");
    assert.ok(bounds.width >= 24, "usable icon tap target");
    const gap = bounds.x - (navBounds.x + navBounds.width);
    assert.ok(gap > 0 && gap <= 16, `directly beside Navigate: ${gap}px`);
    const url = `${origin}/location/fixture-park`;
    await share.click();
    assert.deepEqual(await page.evaluate(() => window.shares[0]), {
      title: location.name,
      url,
    });
    await page.evaluate(() => {
      window.shareMode = "cancel";
    });
    await share.click();
    assert.deepEqual(await page.evaluate(() => window.copies), []);
    await page.evaluate(() => {
      window.shareMode = "copy";
    });
    await share.click();
    assert.deepEqual(await page.evaluate(() => window.copies), [url]);
    await page.evaluate(() => {
      window.shareMode = "manual";
    });
    await share.click();
    const fallback = dialog.getByRole("textbox", {
      name: nl ? "Kopieer deze locatielink:" : "Copy this location link:",
    });
    assert.equal(await fallback.inputValue(), url);
    assert.equal(await fallback.getAttribute("readonly"), "");
    if (multipleDestinations) {
      await navigate.click();
      await page
        .getByRole("heading", { name: "Choose a destination" })
        .waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(`Location sharing passed at ${width}px (${locale})`);
    await page.close();
  }
} finally {
  await browser.close();
}
