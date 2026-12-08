import type { Page } from '@playwright/test';

export const frontPriorityLink = (page: Page, priority: string) =>
	page
		.getByTestId('front-priorities')
		.getByTestId('front-priority-link')
		.and(page.getByRole('link', { name: priority, exact: true }));
