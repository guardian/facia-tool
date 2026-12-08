import type { Locator, Page } from "@playwright/test";

export async function releaseDrag(page: Page) {
  try {
    await page.keyboard.press("Escape");
  } finally {
    await page.mouse.up();
  }
}

export async function dragOver(page: Page, source: Locator, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  await source.hover();
  const destination = await target.boundingBox();
  if (!destination) throw new Error(`No visible drop target: ${target}`);
  const centerX = destination.x + destination.width / 2;
  const centerY = destination.y + destination.height / 2;
  await page.mouse.down();
  try {
    await page.mouse.move(centerX, centerY, { steps: 10 });
    await page.mouse.move(centerX + 1, centerY);
  } catch (error) {
    await releaseDrag(page);
    throw error;
  }
}

export async function inspectDrag(page: Page, inspect: () => Promise<void>) {
  try {
    await inspect();
  } finally {
    await releaseDrag(page);
  }
}