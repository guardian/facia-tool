import type { Page } from '@playwright/test';

export const feedItems = (page: Page) => page.getByTestId('feed-item');
export const feedItem = (page: Page, title: string) =>
	feedItems(page).filter({ hasText: title });

export const feedTypeFilter = (page: Page) =>
	page.getByLabel('Filter by type:');
export const feedText = (page: Page, text: string) =>
	feedTypeFilter(page).locator('../..').getByText(text, { exact: true });
export const articleSearchInput = (page: Page) =>
	page.getByPlaceholder('Search content');
export const eventGraphicSearchInput = (page: Page) =>
	page.getByPlaceholder('Search event graphics');
export const selectFeedType = (page: Page, label: string) =>
	feedTypeFilter(page).selectOption({ label });
