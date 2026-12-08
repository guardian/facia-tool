import type { Page } from "@playwright/test";
import { Given, Then, When, expect } from "./fixtures.js";
import { feedItem } from "./support/feed.js";

const hoveredItem = (page: Page) =>
  page.getByTestId("feed-item").and(page.locator(":hover"));
const hoverActions = (page: Page) =>
  hoveredItem(page).getByTestId("hover-actions-wrapper");
const clipboardAction = (page: Page) =>
  hoverActions(page).getByTestId("add-to-clipboard-hover-button");
const ophanAction = (page: Page) =>
  hoverActions(page).getByTestId("ophan-hover-button");

const collectionDropZone = (page: Page, name: string) =>
  page
    .getByTestId("collection")
    .filter({ has: page.getByTitle(name, { exact: true }) })
    .getByTestId("drop-zone")
    .filter({ hasText: "Place here" })
    .first();
const collectionDropIndicator = (page: Page, name: string) =>
  collectionDropZone(page, name).locator(":scope > div");

Given(
  "the feed contains the article {string}",
  async ({ page }, title: string) => {
    await expect(feedItem(page, title)).toBeVisible();
  },
);

Given("the article feed is set to {string}", async ({ page }, mode: string) => {
  const radio = page
    .getByRole("radio", { name: mode, exact: true })
    .and(page.locator('[name="capiFeed"]'));
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
});


Then(
  "the feed article {string} should show its section, publication age, thumbnail, and audience",
  async ({ page }, title: string) => {
    const item = feedItem(page, title);
    await expect.soft(item.getByText(/^Society \/ News$/)).toBeVisible();
    await expect.soft(item.getByText(/^\d+ (day|month|year)s?$/)).toBeVisible();
    await expect.soft(item.getByTitle("United Kingdom audience")).toBeVisible();
    await expect
      .soft(item.locator('[style*="favicon-32x32.png"]'))
      .toBeVisible();
  },
);

Then(
  "the feed article {string} should show a video content indicator",
  async ({ page }, title: string) => {
    await expect(
      feedItem(page, title).getByTitle("This media has video content."),
    ).toBeVisible();
  },
);

Then(
  "the feed article {string} should not show a video content indicator",
  async ({ page }, title: string) => {
    await expect(
      feedItem(page, title).getByTitle("This media has video content."),
    ).toHaveCount(0);
  },
);

When("I hover over the feed item {string}", async ({ page }, title: string) => {
  await feedItem(page, title).getByRole("heading", { name: title }).hover();
});

Then("the hovered item should offer Clipboard", async ({ page }) => {
  await expect(clipboardAction(page)).toBeVisible();
});

Then(
  "its View action should link to {string}",
  async ({ page }, url: string) => {
    const view = hoverActions(page)
      .getByRole("link")
      .and(page.locator(':not([data-testid="ophan-hover-button"])'));
    await expect(view).toBeVisible();
    await expect(view).toHaveAttribute("href", url);
  },
);

Then(
  "its Ophan action should link to {string}",
  async ({ page }, url: string) => {
    await expect(ophanAction(page)).toBeVisible();
    await expect(ophanAction(page)).toHaveAttribute("href", url);
  },
);

Then("the hovered item should not offer Ophan", async ({ page }) => {
  await expect(ophanAction(page)).toHaveCount(0);
});

When(
  "I hover over the Clipboard action for {string}",
  async ({ page }, title: string) => {
    await feedItem(page, title).getByRole("heading", { name: title }).hover();
    await clipboardAction(page).hover();
  },
);

Then(
  "I should see the {string} tooltip on the hovered item",
  async ({ page }, text: string) => {
    await expect(
      hoverActions(page).getByText(text, { exact: true }),
    ).toBeVisible();
  },
);

When("I move the pointer away from the action", async ({ page }) => {
  await hoveredItem(page).getByTestId("headline").hover();
});

Then(
  "I should not see the {string} tooltip on the hovered item",
  async ({ page }, text: string) => {
    await expect(
      hoverActions(page).getByText(text, { exact: true }),
    ).toHaveCount(0);
  },
);

Then(
  "the hovered item should show the kind {string}",
  async ({ page }, kind: string) => {
    await expect(
      hoveredItem(page).getByText(kind, { exact: true }),
    ).toBeVisible();
  },
);

Then("the hovered item should not offer View or Ophan", async ({ page }) => {
  await expect(hoverActions(page).getByRole("link")).toHaveCount(0);
});

When(
  "I drag {string} over the {string} collection",
  async ({ page }, title: string, collection: string) => {
    const source = feedItem(page, title).getByRole("heading", { name: title });
    const target = collectionDropIndicator(page, collection);
    await target.scrollIntoViewIfNeeded();
    await source.hover();
    const destination = await target.boundingBox();
    if (!destination) {
      throw new Error(`No visible drop zone in collection "${collection}"`);
    }

    const x = destination.x + destination.width / 2;
    const y = destination.y + destination.height / 2;
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 10 });
    await page.mouse.move(x + 1, y);
  },
);

Then(
  "the {string} collection should show where the article can be placed",
  async ({ page }, collection: string) => {
    try {
      const dropZone = collectionDropZone(page, collection);
      await expect(
        dropZone.getByText("Place here", { exact: true }),
      ).toBeVisible();
      await expect(collectionDropIndicator(page, collection)).toHaveCSS(
        "opacity",
        "1",
      );
    } finally {
      // Check the placement affordance without modifying the shared collection.
      await page.keyboard.press("Escape");
      await page.mouse.up();
    }
  },
);
