// Exercise the real drawer and share controls with a read-only API fixture.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.PAWPATHS_TEST_URL || "http://127.0.0.1:3109";
const location = {
  id: "fixture-park",
  slug: "fixture-park",
  name: "Fixture park",
  city: "Amsterdam",
  country: "Netherlands",
  type: ["park"],
  characteristics: [],
  coordinatePoints: [],
  photos: [],
  reviews: [],
  warnings: [],
  routes: [
    { id: "blue", name: "Blue loop", url: "https://example.com/blue" },
    { id: "green & #2", name: "Green loop without an external URL", url: "" },
  ],
};
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
    : {}),
});
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    page.setDefaultTimeout(12_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => {
      window.shareMode = "native";
      window.routeShares = [];
      window.clipboardCopies = [];
      Object.defineProperty(navigator, "share", {
        configurable: true,
        get() {
          if (window.shareMode === "copy" || window.shareMode === "manual")
            return undefined;
          return async (data) => {
            window.routeShares.push(data);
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
              throw new Error("Clipboard not available");
            window.clipboardCopies.push(url);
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
            ? location
            : path === "/api/locations"
              ? { items: [location], total: 1, limit: 20, nextCursor: null }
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
    const navigate = (path) =>
      page.evaluate(
        (path) =>
          document
            .querySelector("#__nuxt")
            .__vue_app__.config.globalProperties.$nuxt.$router.push(path),
        path,
      );
    await navigate("/location/fixture-park?mode=list&q=private-search-context");
    const dialog = page.getByRole("dialog");
    assert.equal(
      await dialog
        .getByRole("tab", { name: "Overview", exact: true })
        .getAttribute("aria-selected"),
      "true",
    );
    await dialog.getByRole("tab", { name: "Routes" }).click();
    const blue = dialog.getByRole("button", {
      name: "Share route: Blue loop",
      exact: true,
    });
    const green = dialog.getByRole("button", {
      name: /^Share route: Green loop/,
    });
    assert.equal(
      await dialog
        .getByRole("link", { name: "Blue loop" })
        .getAttribute("href"),
      "https://example.com/blue",
    );
    await blue.click();
    const native = await page.evaluate(() => window.routeShares[0]);
    assert.deepEqual(native, {
      title: "Blue loop",
      url: `${origin}/location/fixture-park?routeId=blue`,
    });

    await page.evaluate(() => {
      window.shareMode = "cancel";
    });
    await blue.click();
    assert.deepEqual(await page.evaluate(() => window.clipboardCopies), []);

    await page.evaluate(() => {
      window.shareMode = "copy";
    });
    await green.click();
    await dialog.getByText("Route link copied.", { exact: true }).waitFor();
    const copied = await page.evaluate(() => window.clipboardCopies[0]);
    assert.notEqual(copied, native.url);
    const link = new URL(copied);
    assert.deepEqual(
      [...link.searchParams],
      [["routeId", location.routes[1].id]],
    );

    await page.evaluate(() => {
      window.shareMode = "manual";
    });
    await green.click();
    const manual = dialog.getByRole("textbox", { name: "Route link" });
    assert.equal(await manual.inputValue(), copied);
    assert.equal(await manual.getAttribute("readonly"), "");

    // Enter the copied URL from a separate app route as a signed-out recipient.
    await navigate("/account/reset");
    await navigate(link.pathname + link.search);
    assert.equal(
      await dialog
        .getByRole("tab", { name: "Routes" })
        .getAttribute("aria-selected"),
      "true",
    );
    const selected = dialog.locator('li[aria-current="true"]');
    assert.match(await selected.innerText(), /Green loop/);
    await navigate("/location/fixture-park?routeId=blue");
    assert.match(await selected.innerText(), /Blue loop/);
    await navigate("/location/fixture-park?routeId=removed");
    await dialog
      .getByText("This shared route is no longer available.")
      .waitFor();
    assert.equal(await selected.count(), 0);
    assert.deepEqual(errors, []);
    console.log(`Route sharing and recipient links passed at ${width}px`);
    await page.close();
  }
} finally {
  await browser.close();
}
