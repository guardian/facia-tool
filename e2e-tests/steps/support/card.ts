import type { Locator, Page } from '@playwright/test';

export const cardHeadline = (scope: Page | Locator, title?: string) => {
	const headline = scope.getByTestId('headline');
	return title === undefined
		? headline
		: headline.and(scope.getByText(title, { exact: true }));
};
