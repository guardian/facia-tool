import { Given, Then, When, expect } from './fixtures.js';
import { feedText } from './support/feed.js';
import { homeLogo, priorityLink } from './support/front.js';
import { editorialFrontUrl, landingUrl } from './support/urls.js';

Given('the application stack is running', async ({ stack }) => {
	const response = await fetch(`${stack.baseUrl}/_healthcheck`);
	expect(response.ok).toBe(true);
});

Given('I am signed in through pan-domain auth', async ({ page, stack }) => {
	await page.goto(`${stack.baseUrl}/cookie`);
	await expect(page).toHaveURL(landingUrl(stack));
});

Given('I have opened the Fronts Tool landing page', async ({ page, stack }) => {
	await page.goto(landingUrl(stack));
});

Given('I have opened the editorial fronts page', async ({ page, stack }) => {
	await page.goto(editorialFrontUrl(stack));
});

Then('I should see the Front priorities navigation', async ({ page }) => {
	await expect(
		page.getByRole('heading', { name: 'Front priorities' }),
	).toBeVisible();
});

Then('I should see a link to the editorial fronts', async ({ page }) => {
	await expect(page.getByRole('link', { name: 'editorial' })).toBeVisible();
});

Then('I should see {string} in the feed', async ({ page }, text: string) => {
	await expect(feedText(page, text)).toBeVisible();
});

Then(
	'I should see {string} listed among the front priorities',
	async ({ page }, name: string) => {
		await expect(priorityLink(page, name)).toBeVisible();
	},
);

When('I choose the {string} priority', async ({ page }, name: string) => {
	await priorityLink(page, name).click();
});

When('I follow the home logo', async ({ page }) => {
	await homeLogo(page).click();
});

When('I reload the page', async ({ page }) => {
	await page.reload();
});

Then('I should be on the landing page', async ({ page, stack }) => {
	// The home logo links to "/v2/" with a trailing slash.
	await expect(page).toHaveURL(`${landingUrl(stack)}/`);
});

Then('I should be on the editorial fronts page', async ({ page, stack }) => {
	await expect(page).toHaveURL(editorialFrontUrl(stack));
});

Then(
	'the browser tab should be titled {string}',
	async ({ page }, title: string) => {
		await expect(page).toHaveTitle(title);
	},
);
