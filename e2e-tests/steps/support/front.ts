import type { Page } from '@playwright/test';

export const frontName = (page: Page) => page.getByTestId('front-name');
export const openFrontNames = (page: Page) => frontName(page).allTextContents();
export const feedHeaderLogo = (page: Page) =>
	page.getByTitle('Click to manage active fronts');
export const feedHeaderLink = (page: Page, name: string) =>
	feedHeaderLogo(page).locator('..').getByRole('link', { name, exact: true });
export const frontsMenuButton = (page: Page) =>
	page.getByTestId('fronts-menu-button');
