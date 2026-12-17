import { Then, When, expect } from './fixtures.js';
import { clipboardToggle } from './support/clipboard.js';
import { feedTypeFilter } from './support/feed.js';
import { feedHeaderLogo, frontName, openFrontNames } from './support/front.js';

Then(
	'I should see the front named {string}',
	async ({ page }, name: string) => {
		await expect(frontName(page)).toHaveText(name);
	},
);

Then(
	'the feed header should show the number of open fronts',
	async ({ page }) => {
		await expect(frontName(page).first()).toBeVisible();
		await expect(feedHeaderLogo(page)).toHaveText(
			String(await frontName(page).count()),
		);
	},
);

When(
	'I open the current fronts menu from the feed header',
	async ({ page }) => {
		await feedHeaderLogo(page).click();
	},
);

Then('I should see the list of currently open fronts', async ({ page }) => {
	const names = await openFrontNames(page);
	expect(names.length).toBeGreaterThan(0);
	for (const name of names) {
		await expect(
			page
				.getByTitle(name, { exact: true })
				.and(page.locator(':not([data-testid="front-name"])')),
		).toBeVisible();
	}
});

Then('I should see the feed beside the open front', async ({ page }) => {
	await expect(feedTypeFilter(page)).toBeVisible();
	await expect(frontName(page).first()).toBeVisible();
});

Then('I should see the clipboard toggle', async ({ page }) => {
	await expect(clipboardToggle(page)).toBeVisible();
});
