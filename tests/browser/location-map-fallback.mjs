// Run against a local Nuxt dev server. Intercepts all API calls; no live writes.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const baseURL = process.env.PAWPATHS_TEST_URL || "http://127.0.0.1:3107";
const user = {
  id: "member",
  name: "Member",
  email: "member@example.test",
  role: "member",
  emailVerified: true,
};
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
    : {}),
  args: ["--disable-webgl"],
});

try {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(12_000);
    const errors = [];
    const submissions = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() === "POST" && url.pathname === "/api/locations") {
        submissions.push(request.postDataJSON());
        return route.fulfill({ json: { contribution: { status: "pending" } } });
      }
      assert.equal(
        request.method(),
        "GET",
        `Unexpected write: ${url.pathname}`,
      );
      if (url.pathname === "/api/geo/search") {
        if (url.searchParams.get("q") === "Unavailable")
          return route.fulfill({ status: 503, json: {} });
        return route.fulfill({
          json: [
            {
              id: "test",
              label: "Fixture park, Amsterdam",
              latitude: 52.3,
              longitude: 4.9,
            },
          ],
        });
      }
      if (url.pathname === "/api/geo/reverse") {
        return route.fulfill({ status: 503, json: {} });
      }
      const fixtures = {
        "/api/auth/profile": { user },
        "/api/auth/get-session": { user, session: {} },
        "/api/locations": {
          items: [],
          total: 0,
          limit: 20,
          nextCursor: null,
          metadata: {},
        },
      };
      return route.fulfill({ json: fixtures[url.pathname] ?? {} });
    });
    await page.goto(`${baseURL}/account/reset`);
    await page.waitForFunction(
      () =>
        document.querySelector("#__nuxt")?.__vue_app__?.config.globalProperties
          .$nuxt?.isHydrating === false,
    );
    await page.evaluate(async (member) => {
      const app =
        document.querySelector("#__nuxt").__vue_app__.config.globalProperties
          .$nuxt;
      app.payload.state["$sauth:user"] = member;
      app.payload.state["$sauth:is-loaded"] = true;
      await app.$router.push("/search?mode=list");
    }, user);

    await page
      .getByRole("button", { name: "Add location", exact: true })
      .click();
    await page.getByRole("textbox", { name: /Name/ }).fill("Fixture park");
    await page.getByRole("combobox", { name: "Type", exact: true }).click();
    await page.getByRole("option", { name: "Park", exact: true }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "Map", exact: true }).click();
    await page.getByRole("button", { name: "Edit map", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "Edit map points" });
    await editor.getByText("Map unavailable.", { exact: false }).waitFor();
    const selectArea = async () => {
      const replace = editor.getByRole("button", {
        name: "Replace position",
        exact: true,
      });
      if (!(await replace.isVisible())) {
        await editor
          .getByRole("button", { name: "General location", exact: true })
          .click();
      }
      await replace.click();
    };
    const confirm = editor.getByRole("button", { name: "Confirm position" });
    const cancel = editor.getByRole("button", { name: "Cancel placement" });
    const search = editor.getByPlaceholder("Search address or place");
    await selectArea();
    await search.fill("Fixture park");
    await editor
      .getByRole("button", { name: "Fixture park, Amsterdam" })
      .click();
    assert.equal(await confirm.isEnabled(), true);
    await cancel.click();

    await selectArea();
    assert.equal(await confirm.isEnabled(), false);
    await search.fill("Unavailable");
    await editor.getByText("Could not search for that address.").waitFor();
    await editor.getByRole("button", { name: "Enter coordinates" }).click();
    const coordinates = editor.getByRole("textbox", {
      name: "Latitude, longitude",
    });
    await coordinates.fill("95, 4");
    await coordinates.press("Enter");
    await editor
      .getByRole("alert")
      .getByText(/Enter latitude from/)
      .waitFor();
    assert.equal(await confirm.isEnabled(), false);
    await coordinates.fill("52.2210714, 5.2099216");
    await editor.getByRole("button", { name: "Use coordinates" }).click();
    assert.equal(await confirm.isEnabled(), true);
    assert.deepEqual(submissions, []);
    await confirm.click();
    await page.keyboard.press("Escape");
    await editor.waitFor({ state: "hidden" });
    await page.getByRole("textbox", { name: /City/ }).fill("Amsterdam");
    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page
      .getByText("Thanks. Your location is waiting for maintainer review.")
      .waitFor();
    assert.equal(submissions.length, 1);
    assert.equal(submissions[0].latitude, 52.221071);
    assert.equal(submissions[0].longitude, 5.209922);
    assert.deepEqual(submissions[0].photos, []);
    assert.deepEqual(errors, []);
    console.log(`No-map pending submission passed at ${width} × ${height}`);
    await page.close();
  }
} finally {
  await browser.close();
}
