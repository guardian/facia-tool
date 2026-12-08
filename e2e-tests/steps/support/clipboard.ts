import { expect, type Page } from '@playwright/test';
import type { StackConnection } from '../../setup/stack/types.js';

export const clipboard = (page: Page) => page.getByTestId('clipboard');
export const clipboardWrapper = (page: Page) =>
	page.getByTestId('clipboard-wrapper');
export const clipboardToggle = (page: Page) =>
	page.getByLabel('Clipboard', { exact: true });
export const clipboardItem = (page: Page, title: string) =>
	clipboard(page).getByTestId('event-graphic').filter({ hasText: title });

export async function resetClipboard(page: Page, stack: StackConnection) {
	const response = await page.request.put(
		`${stack.baseUrl}/userdata/clipboard`,
		{ data: [] },
	);
	await expect(response).toBeOK();
	await page.reload();
}
