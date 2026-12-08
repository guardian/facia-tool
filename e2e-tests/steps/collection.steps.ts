import { Then, When, expect } from './fixtures.js';
import {
	collection,
	collectionCardHeadline,
	collectionDropIndicator,
	collectionDropZone,
	collectionItemCount,
} from './support/collection.js';
import { dragOver, inspectDrag } from './support/dragAndDrop.js';
import { feedItem } from './support/feed.js';

Then(
	'I should see the collection named {string}',
	async ({ page }, name: string) => {
		await expect(collection(page, name)).toBeVisible();
	},
);

Then(
	'I should see the article card named {string}( in the collection)',
	async ({ page }, name: string) => {
		await expect(collectionCardHeadline(page, name)).toBeVisible();
	},
);

When(
	'I drag {string} over the {string} collection',
	async ({ page }, title: string, name: string) => {
		const source = feedItem(page, title).getByRole('heading', { name: title });
		await dragOver(page, source, collectionDropIndicator(page, name));
	},
);

Then(
	'the {string} collection should show where the article can be placed',
	async ({ page }, name: string) => {
		await inspectDrag(page, async () => {
			await expect(
				collectionDropZone(page, name).getByText('Place here', { exact: true }),
			).toBeVisible();
			await expect(collectionDropIndicator(page, name)).toHaveCSS(
				'opacity',
				'1',
			);
		});
	},
);

Then(
	'the {string} collection should show {string}',
	async ({ page }, name: string, count: string) => {
		await expect(collectionItemCount(page, name)).toHaveText(
			new RegExp(`^${count.replace(' ', '\\s*')}$`),
		);
	},
);
