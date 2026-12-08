import { Given, Then, expect } from './fixtures.js';
import { feedText } from './support/feed.js';
import { frontPriorityLink } from './support/landing.js';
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
	await expect(frontPriorityLink(page, 'editorial')).toBeVisible();
});

Then('I should see {string} in the feed', async ({ page }, text: string) => {
	await expect(feedText(page, text)).toBeVisible();
});
