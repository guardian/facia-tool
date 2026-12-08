import type { Page } from "@playwright/test";

export const feedItem = (page: Page, title: string) =>
  page.getByTestId("feed-item").filter({ hasText: title });