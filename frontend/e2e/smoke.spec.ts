import { expect, test } from "@playwright/test";

/**
 * Basic navigation/rendering smoke coverage: the app shell loads on the Tune screen, the
 * health indicator reaches the server, and the four built-in DCS/PLC templates that
 * `bhtune-db`'s `seed_builtin_templates` seeds into every fresh database (see
 * `db-seed-templates`) render in the Templates list. Deliberately no interaction with
 * tune/write-back flows here -- that's `tune.spec.ts`'s job.
 */
test.describe("app shell", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/runs/last-request", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "null",
      }),
    );
    await page.route("**/api/runs/draft", async (route) => {
      if (route.request().method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: "null",
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: route.request().postData() ?? "{}",
        });
      }
    });
  });

  test("loads, reaches a healthy driver, and lands on the Tune screen", async ({
    page,
  }) => {
    await page.goto("/");

    // The index route redirects to /runs/new (see App.tsx's route table) -- starting a
    // tune is the app's default landing page (`ui-tune-nav`).
    await expect(page).toHaveURL(/\/runs\/new$/);
    await expect(
      page.locator("header").getByText("BHTune", { exact: true }),
    ).toBeVisible();

    await expect(page.getByRole("link", { name: "Tune" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Templates" })).toBeVisible();
    await expect(page.getByRole("link", { name: "History" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Config" })).toBeVisible();
    const docsLink = page.getByRole("link", {
      name: "Docs (opens in a new tab)",
    });
    await expect(docsLink).toBeVisible();
    await expect(docsLink).toHaveAttribute("target", "_blank");
    await expect(
      page.getByRole("button", { name: "Reset to defaults" }),
    ).toBeVisible();

    // The health indicator polls a real `/api/health` -- confirms this isn't a static mock.
    const healthStatus = page.locator("output");
    await expect(healthStatus).toHaveText(
      "Connected to BHTune server: Connected — the BHTune HTTP service is reachable. This does not test OPC DA connectivity.",
    );
    await expect(page.locator(".health-indicator-dot")).toBeVisible();
    await expect(page.locator(".health-indicator-dot")).toHaveAttribute(
      "title",
      "Connected — the BHTune HTTP service is reachable. This does not test OPC DA connectivity.",
    );

    const healthResponse = await page.request.get("/api/health");
    expect(healthResponse.ok()).toBeTruthy();
    const health = (await healthResponse.json()) as { version: string };
    await expect(docsLink).toHaveAttribute(
      "href",
      `https://bytehound-labs.github.io/bhtune/version?v=${encodeURIComponent(health.version)}`,
    );
    await expect(
      page.getByText(`v${health.version}`, { exact: true }),
    ).toBeVisible();
  });

  test("disables only driver-inert controls in Simulator mode", async ({
    page,
  }) => {
    await page.route("**/api/runs/last-request", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "null",
      }),
    );

    await page.goto("/runs/new");
    await expect(page.getByLabel("Driver")).toHaveValue("simulator");

    const template = page.getByLabel("Template");
    await expect(template).not.toHaveValue("");
    await expect(template).toBeEnabled();
    await expect(
      page.getByText(
        "The selected template formats calculated PID constants using that system's native conventions (for example, gain versus proportional band).",
      ),
    ).toBeVisible();
    const modelInfo = page.getByTestId("simulator-model-info");
    await expect(modelInfo).toBeVisible();
    await expect(modelInfo).toContainText(
      "Model used: first-order-plus-dead-time (FOPDT)",
    );
    await expect(modelInfo).toContainText("G(s) = K");
    await expect(
      page.locator('[data-doc-section="new-tune.simulator-model"]'),
    ).toContainText("Model used");

    const startsWithLabel = (label: string) =>
      new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);

    await Promise.all(
      ["Bridge host", "OPC DA server ProgID", "Tag name"].map((label) =>
        expect(
          page.getByRole("textbox", { name: startsWithLabel(label) }),
        ).toBeDisabled(),
      ),
    );
    await expect(
      page.getByRole("checkbox", {
        name: startsWithLabel("Allow automatic PID write"),
      }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("combobox", {
        name: startsWithLabel("Apply PID settings on completion"),
      }),
    ).toHaveCount(0);

    await expect(page.getByText("Loop mapping", { exact: true })).toHaveCount(
      0,
    );
    await expect(
      page.getByText("Automatic PID settings", { exact: true }),
    ).toHaveCount(0);
    await Promise.all(
      ["Process type", "Controller type"].map((label) =>
        expect(
          page.getByRole("combobox", { name: startsWithLabel(label) }),
        ).toBeEnabled(),
      ),
    );
    await expect(
      page.getByRole("combobox", {
        name: startsWithLabel("Controller direction"),
      }),
    ).toBeEnabled();
    await Promise.all(
      [
        "Relay amplitude (%)",
        "Cycles to skip",
        "Cycles to count",
        "Noise protection (s)",
        "PV range high",
        "MV range high",
        "Process gain",
        "Time constant τ (s)",
      ].map((label) =>
        expect(
          page.getByRole("spinbutton", { name: startsWithLabel(label) }),
        ).toBeEnabled(),
      ),
    );
    await expect(
      page.getByRole("spinbutton", {
        name: startsWithLabel("Noise protection (s)"),
        description:
          "Minimum delay between relay switches. High process noise can trigger false relay switches and produce unreliable PID parameters.",
      }),
    ).toBeVisible();
  });

  test("opens every New Tune section by default and toggles each section", async ({
    page,
  }) => {
    await page.goto("/runs/new");

    // oxlint-disable no-await-in-loop -- Each open/close assertion depends on the preceding click.
    for (const title of [
      "Connection",
      "Test parameters",
      "Simulator parameters",
      "Model used",
    ]) {
      const section = page.locator("details").filter({
        has: page.locator("summary", { hasText: title }),
      });

      await expect(section).toHaveAttribute("open", "");
      await section.locator("summary").click();
      await expect(section).not.toHaveAttribute("open", "");
      await section.locator("summary").click();
      await expect(section).toHaveAttribute("open", "");
    }
    // oxlint-enable no-await-in-loop
  });

  test("collapses OPC Loop mapping with a template-defaults badge", async ({
    page,
  }) => {
    await page.goto("/runs/new");
    await page.getByLabel("Driver").selectOption("opcda");
    const mapping = page.locator("details").filter({
      has: page.locator("summary", { hasText: "Loop mapping" }),
    });
    await expect(mapping).not.toHaveAttribute("open", "");
    await expect(mapping).toContainText("Template defaults");
  });

  test("marks Model used active at the bottom of the Simulator form", async ({
    page,
  }) => {
    await page.goto("/runs/new");
    await expect(
      page.getByRole("navigation", { name: "On this page" }),
    ).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(
      page
        .getByRole("navigation", { name: "On this page" })
        .getByRole("button", { name: "Model used" }),
    ).toHaveAttribute("aria-current", "location");
  });

  test("toggles and persists the light/dark theme", async ({ page }) => {
    await page.goto("/");

    const appShell = page.locator("#root > div").first();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect
      .poll(() =>
        appShell.evaluate(
          (element) =>
            element.ownerDocument.defaultView?.getComputedStyle(element)
              .backgroundColor,
        ),
      )
      .toBe("rgb(30, 30, 46)");
    await page
      .getByRole("button", { name: "Switch to Catppuccin light theme" })
      .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect
      .poll(() =>
        appShell.evaluate(
          (element) =>
            element.ownerDocument.defaultView?.getComputedStyle(element)
              .backgroundColor,
        ),
      )
      .toBe("rgb(239, 241, 245)");
    await expect(
      page.getByRole("button", { name: "Switch to Catppuccin dark theme" }),
    ).toBeVisible();

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(
      page.getByRole("button", { name: "Switch to Catppuccin dark theme" }),
    ).toBeVisible();
  });

  test("lists the seeded templates", async ({ page }) => {
    await page.goto("/templates");

    await Promise.all(
      [
        "Yokogawa CentumVP",
        "Honeywell Experion",
        "Schneider Modicon",
        "Allen-Bradley PlantPAx",
      ].map((name) =>
        expect(page.getByText(name, { exact: true })).toBeVisible(),
      ),
    );
  });

  test("prefills tune settings without carrying forward notes", async ({
    page,
  }) => {
    await page.route("**/api/runs/last-request", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          tagname: "Sim.Loop1.PV",
          template: "Yokogawa CentumVP",
          process_type: "flow",
          controller_type: "pi",
          relay_amp: 10,
          driver: "simulator",
          notes: "Do not copy this note",
          // Legacy global timing data is intentionally ignored by NewRunPage.
          poll_interval_ms: 5,
          direction: "reverse",
          pv_range_high: 100,
          pv_range_low: 0,
          mv_range_high: 100,
          mv_range_low: 0,
        }),
      }),
    );

    await page.goto("/runs/new");
    await expect(
      page.getByText("Loaded settings from the most recent tune."),
    ).toBeVisible();
    await expect(page.getByLabel("Poll interval")).toHaveCount(0);
    await expect(page.getByLabel("Notes")).toHaveValue("");
  });

  test("navigates between Tune, History, Templates, and Config via the header nav", async ({
    page,
  }) => {
    await page.goto("/templates");

    await page.getByRole("link", { name: "History" }).click();
    await expect(page).toHaveURL(/\/runs$/);
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();

    await page.getByRole("link", { name: "Templates" }).click();
    await expect(page).toHaveURL(/\/templates$/);

    await page.getByRole("link", { name: "Tune", exact: true }).click();
    await expect(page).toHaveURL(/\/runs\/new$/);

    await page.getByRole("link", { name: "Config" }).click();
    await expect(page).toHaveURL(/\/config$/);
    await expect(
      page.getByRole("heading", { name: "Configuration", exact: true }),
    ).toBeVisible();
  });
});
