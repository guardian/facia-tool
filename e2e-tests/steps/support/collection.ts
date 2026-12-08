import type { Page } from '@playwright/test';
import { cardHeadline } from './card.js';

export const collections = (page: Page) => page.getByTestId('collection');
export const collectionCardHeadline = (page: Page, name: string) =>
	cardHeadline(collections(page), name);
export const collection = (page: Page, name: string) =>
	collections(page).filter({
		has: page
			.getByTestId('collection-header')
			.getByTestId('collection-title')
			.and(page.getByText(name, { exact: true })),
	});
export const collectionDropZone = (page: Page, name: string) =>
	collection(page, name)
		.getByTestId('drop-zone')
		.filter({ hasText: 'Place here' })
		.first();
export const collectionDropIndicator = (page: Page, name: string) =>
	collectionDropZone(page, name).locator(':scope > div');
