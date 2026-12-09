import { Given, Then, When, expect } from './fixtures.js';
import {
	clipboardItem,
	clipboardToggle,
	clipboardWrapper,
	resetClipboard,
} from './support/clipboard.js';
import { feedItem } from './support/feed.js';
import { clipboardAction, hoverOverCard } from './support/hover.js';

Given('the clipboard is empty', async ({ page, stack }) => {
	await resetClipboard(page, stack);
});

When(
	'I add the event graphic {string} to the clipboard',
	async ({ page }, title: string) => {
		await hoverOverCard(page, feedItem(page, title), title);
		await clipboardAction(page).click();
	},
);

Then(
	'the clipboard should contain the event graphic {string}',
	async ({ page }, title: string) => {
		await expect(clipboardItem(page, title, 'event-graphic')).toBeVisible();
	},
);

Given('the clipboard is closed', async ({ page }) => {
	const wrapper = clipboardWrapper(page);
	await expect(clipboardToggle(page)).toBeVisible();
	if (await wrapper.isVisible()) await clipboardToggle(page).click();
	await expect(wrapper).toBeHidden();
});

When('I toggle the clipboard', async ({ page }) => {
	await clipboardToggle(page).click();
});

Then('the clipboard should be open beside the feed', async ({ page }) => {
	await expect(clipboardWrapper(page)).toBeVisible();
});
