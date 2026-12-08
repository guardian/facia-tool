import type { Page } from "@playwright/test";

export const feedItems = (page: Page) => page.getByTestId("feed-item");
export const feedItem = (page: Page, title: string) =>
  feedItems(page).filter({ hasText: title });