import type { Page } from '@playwright/test';
import { Given, Then, When, expect } from './fixtures.js';
import { cardHeadline } from './support/card.js';
import {
	articleSearchInput,
	eventGraphicSearchInput,
	feedItem,
	feedItems,
	feedTypeFilter,
	selectFeedType,
} from './support/feed.js';
import { feedHeaderLink } from './support/front.js';
import {
	clipboardAction,
	hoverActions,
	hoveredItem,
	hoverOverCard,
	ophanAction,
} from './support/hover.js';
import { eventGraphicKind, eventGraphicTitles } from './support/testData.js';

const filterFeedByType = async ({ page }: { page: Page }, label: string) => {
	await selectFeedType(page, label);
};

Given('the feed is filtered by type {string}', filterFeedByType);
When('I filter the feed by type {string}', filterFeedByType);

Then(
	'the feed type filter should be set to {string}',
	async ({ page }, label: string) => {
		await expect(feedTypeFilter(page).locator('option:checked')).toHaveText(
			label,
		);
	},
);

Then(
	'the feed type filter should offer {string} and {string}',
	async ({ page }, first: string, second: string) => {
		await expect(feedTypeFilter(page).locator('option')).toHaveText([
			first,
			second,
		]);
	},
);

Then('I should not see the feed type filter', async ({ page }) => {
	await expect(feedTypeFilter(page)).toHaveCount(0);
});

Then('I should see the article search', async ({ page }) => {
	await expect(articleSearchInput(page)).toBeVisible();
});

Then('I should not see the article search', async ({ page }) => {
	await expect(articleSearchInput(page)).toHaveCount(0);
});

Then(
	'I should see the article card named {string} in the feed',
	async ({ page }, name: string) => {
		await expect(feedItem(page, name)).toBeVisible();
	},
);

Then(
	'I should see every available event graphic with its kind',
	async ({ page }) => {
		for (const title of eventGraphicTitles) {
			await expect(feedItem(page, title)).toContainText(eventGraphicKind);
		}
	},
);

Then('I should not see any event graphics in the feed', async ({ page }) => {
	await expect(feedItem(page, eventGraphicKind)).toHaveCount(0);
});

When(
	'I search event graphics for {string}',
	async ({ page }, query: string) => {
		await eventGraphicSearchInput(page).fill(query);
	},
);

Then(
	'I should only see the event graphic {string}',
	async ({ page }, title: string) => {
		await expect(feedItems(page)).toHaveCount(1);
		await expect(feedItem(page, title)).toBeVisible();
	},
);

Then(
	'I should see a {string} link in the feed header',
	async ({ page }, name: string) => {
		await expect(feedHeaderLink(page, name)).toBeVisible();
	},
);

Then(
	'I should not see a {string} link in the feed header',
	async ({ page }, name: string) => {
		await expect(feedHeaderLink(page, name)).toHaveCount(0);
	},
);

Given(
	'the feed contains the article {string}',
	async ({ page }, title: string) => {
		await expect(feedItem(page, title)).toBeVisible();
	},
);

Given('the article feed is set to {string}', async ({ page }, mode: string) => {
	const radio = page
		.getByRole('radio', { name: mode, exact: true })
		.and(page.locator('[name="capiFeed"]'));
	await page.locator('label').filter({ has: radio }).click();
	await expect(radio).toBeChecked();
});

Then(
	'the feed article {string} should show its section, publication age, thumbnail, and audience',
	async ({ page }, title: string) => {
		const item = feedItem(page, title);
		await expect.soft(item.getByText(/^Society \/ News$/)).toBeVisible();
		await expect.soft(item.getByText(/^\d+ (day|month|year)s?$/)).toBeVisible();
		await expect.soft(item.getByTitle('United Kingdom audience')).toBeVisible();
		await expect
			.soft(item.locator('[style*="favicon-32x32.png"]'))
			.toBeVisible();
	},
);

Then(
	'the feed article {string} should show a video content indicator',
	async ({ page }, title: string) => {
		await expect(
			feedItem(page, title).getByTitle('This media has video content.'),
		).toBeVisible();
	},
);

Then(
	'the feed article {string} should not show a video content indicator',
	async ({ page }, title: string) => {
		await expect(
			feedItem(page, title).getByTitle('This media has video content.'),
		).toHaveCount(0);
	},
);

When('I hover over the feed item {string}', async ({ page }, title: string) => {
	await hoverOverCard(page, feedItem(page, title), title);
});

Then('the hovered item should offer Clipboard', async ({ page }) => {
	await expect(clipboardAction(page)).toBeVisible();
});

Then(
	'its View action should link to {string}',
	async ({ page }, url: string) => {
		const view = hoverActions(page)
			.getByRole('link')
			.and(page.locator(':not([data-testid="ophan-hover-button"])'));
		await expect(view).toBeVisible();
		await expect(view).toHaveAttribute('href', url);
	},
);

Then(
	'its Ophan action should link to {string}',
	async ({ page }, url: string) => {
		await expect(ophanAction(page)).toBeVisible();
		await expect(ophanAction(page)).toHaveAttribute('href', url);
	},
);

Then('the hovered item should not offer Ophan', async ({ page }) => {
	await expect(ophanAction(page)).toHaveCount(0);
});

When(
	'I hover over the Clipboard action for {string}',
	async ({ page }, title: string) => {
		await hoverOverCard(page, feedItem(page, title), title);
		await clipboardAction(page).hover();
	},
);

Then(
	'I should see the {string} tooltip on the hovered item',
	async ({ page }, text: string) => {
		await expect(
			hoverActions(page).getByText(text, { exact: true }),
		).toBeVisible();
	},
);

When('I move the pointer away from the action', async ({ page }) => {
	await cardHeadline(hoveredItem(page)).hover();
});

Then(
	'I should not see the {string} tooltip on the hovered item',
	async ({ page }, text: string) => {
		await expect(
			hoverActions(page).getByText(text, { exact: true }),
		).toHaveCount(0);
	},
);

Then(
	'the hovered item should show the kind {string}',
	async ({ page }, kind: string) => {
		await expect(
			hoveredItem(page).getByText(kind, { exact: true }),
		).toBeVisible();
	},
);

Then('the hovered item should not offer View or Ophan', async ({ page }) => {
	await expect(hoverActions(page).getByRole('link')).toHaveCount(0);
});
