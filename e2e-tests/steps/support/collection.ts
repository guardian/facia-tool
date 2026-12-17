import type { Page } from '@playwright/test';

export const collections = (page: Page) => page.getByTestId('collection');
export const collectionCardHeadline = (page: Page, name: string) =>
	collections(page)
		.getByTestId('headline')
		.and(page.getByText(name, { exact: true }));
export const collection = (page: Page, name: string) =>
	collections(page).filter({ has: page.getByTitle(name, { exact: true }) });
export const collectionDropZone = (page: Page, name: string) =>
	collection(page, name)
		.getByTestId('drop-zone')
		.filter({ hasText: 'Place here' })
		.first();
export const collectionDropIndicator = (page: Page, name: string) =>
	collectionDropZone(page, name).locator(':scope > div');
export const collectionItemCount = (page: Page, name: string) =>
	collection(page, name).getByText(/^\d+\s*items?$/);
