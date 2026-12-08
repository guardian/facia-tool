import { expect, type Page } from '@playwright/test';
import type { StackConnection } from '../../setup/stack/types.js';
import { cardHeadline } from './card.js';

export const clipboard = (page: Page) => page.getByTestId('clipboard');
export const clipboardWrapper = (page: Page) =>
	page.getByTestId('clipboard-wrapper');
export const clipboardToggle = (page: Page) =>
	page.getByLabel('Clipboard', { exact: true });
export const clipboardItem = (
	page: Page,
	title: string,
	cardType?: 'article-body' | 'event-graphic',
) =>
	clipboard(page)
		.getByTestId(cardType ?? /^(article-body|event-graphic)$/)
		.filter({ has: cardHeadline(page, title) });

export async function resetClipboard(page: Page, stack: StackConnection) {
	const response = await page.request.put(
		`${stack.baseUrl}/userdata/clipboard`,
		{ data: [] },
	);
	await expect(response).toBeOK();
	await page.reload();
}
