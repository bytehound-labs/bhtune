import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { settle } from "./capture";
import {
  completedFullRun,
  gifDemoSamples,
  installFullRoutes,
  runningFullRun,
} from "./fixtures";

const framesDir = resolve(
  process.cwd(),
  "test-results/docs-screenshots/tune-demo-frames",
);
const liveCounts = [
  2,
  5,
  ...Array.from({ length: 23 }, (_, index) => 10 + index * 5),
];

type GifFrame = {
  file: string;
  repeat: number;
};

function frameFileName(index: number, label: string) {
  return `frame-${String(index).padStart(4, "0")}-${label}.png`;
}

async function captureFrame(page: Page, file: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  // Viewport (not full-page) screenshots: uniform frame dimensions are
  // required for a stable ffmpeg paletteuse encode, and the crop below
  // only ever shows the top of the page.
  await page.screenshot({
    path: resolve(framesDir, file),
    animations: "disabled",
  });
}

test("tune-demo-gif-frames", async ({ page }) => {
  test.setTimeout(180_000);
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });

  let phase: "live" | "completed" = "live";
  let visibleCount = 2;
  const liveRun = () => ({
    ...runningFullRun,
    samples: gifDemoSamples.slice(0, visibleCount),
  });
  const completedRun = () => ({
    ...completedFullRun,
    samples: gifDemoSamples,
    completed_at: "2025-01-01T00:02:00.000Z",
  });

  await installFullRoutes(page);
  await page.route("**/api/runs/4242", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(phase === "completed" ? completedRun() : liveRun()),
    });
  });
  await page.route("**/api/runs/4242/stream", (route) => {
    const samples = gifDemoSamples.slice(0, visibleCount);
    return route.fulfill({
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
      body: [
        `event: initial\ndata: ${JSON.stringify(runningFullRun.initial_readings)}\n\n`,
        ...samples.map(
          (sample) => `event: sample\ndata: ${JSON.stringify(sample)}\n\n`,
        ),
        `event: done\ndata: ${JSON.stringify({ outcome: "running" })}\n\n`,
      ].join(""),
    });
  });
  await page.route("**/api/runs", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ ...liveRun(), id: 4242 }),
    });
  });

  const frames: GifFrame[] = [];

  await page.goto("/runs/new");
  await settle(page);
  await expect(page.getByRole("heading", { name: "New tune" })).toBeVisible();
  const templateSelect = page.getByLabel("Template");
  const templateOption = templateSelect.locator(
    'option[value="Yokogawa CentumVP"]',
  );
  await expect(templateOption).toHaveCount(1);
  await templateSelect.selectOption("Yokogawa CentumVP");
  await settle(page);
  const formFile = frameFileName(0, "form");
  await captureFrame(page, formFile);
  frames.push({ file: formFile, repeat: 16 });

  let transition: "click" | "goto-fallback" = "click";
  try {
    await page.getByRole("button", { name: "Start tune" }).click();
    await expect(page).toHaveURL(/\/runs\/4242$/, { timeout: 5_000 });
  } catch {
    transition = "goto-fallback";
    await page.goto("/runs/4242");
  }
  test.info().annotations.push({
    type: "tune-demo-transition",
    description:
      transition === "click"
        ? "Start tune click navigated to /runs/4242"
        : "Start tune click failed; navigated directly to /runs/4242",
  });

  // oxlint-disable no-await-in-loop -- Frames must be captured sequentially in story order.
  for (const [index, count] of liveCounts.entries()) {
    phase = "live";
    visibleCount = count;
    await page.goto("/runs/4242");
    await settle(page);
    await expect(
      page.getByText(new RegExp(`^Tick ${count - 1}: PV `)),
    ).toBeVisible();
    await expect(page.getByText("Connection interrupted")).toHaveCount(0);
    const file = frameFileName(
      index + 1,
      `live-${String(count).padStart(3, "0")}`,
    );
    await captureFrame(page, file);
    frames.push({ file, repeat: count === 2 ? 2 : 3 });
  }
  // oxlint-enable no-await-in-loop

  phase = "completed";
  await page.goto("/runs/4242");
  await settle(page);
  await expect(
    page.locator("dd").filter({ hasText: /^Completed$/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Calculated results" }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  let legendBox = await page
    .locator('[data-doc-section="run-detail.trend"] fieldset')
    .first()
    .boundingBox();
  if (!legendBox) {
    legendBox = await page
      .locator("fieldset")
      .filter({ hasText: "Commanded MV" })
      .first()
      .boundingBox();
  }
  if (!legendBox) {
    throw new Error(
      "tune-demo: could not measure the trend legend for the GIF clip height",
    );
  }
  const clipHeight = Math.ceil(legendBox.y + legendBox.height) + 24;
  const completedFile = frameFileName(liveCounts.length + 1, "completed");
  await captureFrame(page, completedFile);
  frames.push({ file: completedFile, repeat: 40 });

  const plan = { clipHeight, fps: 8, width: 800, frames };
  writeFileSync(
    resolve(framesDir, "tune-demo-plan.json"),
    `${JSON.stringify(plan, null, 2)}\n`,
  );
});
