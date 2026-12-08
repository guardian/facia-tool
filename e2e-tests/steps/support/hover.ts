import type { Locator, Page } from '@playwright/test';
import { cardHeadline } from './card.js';
import { feedItems } from './feed.js';

export const hoveredItem = (page: Page) =>
	feedItems(page).and(page.locator(':hover'));
export const hoverActions = (page: Page) =>
	hoveredItem(page).getByTestId('hover-actions-wrapper');
export const hoverAction = (page: Page, testId: string) =>
	hoverActions(page).getByTestId(testId);
export const clipboardAction = (page: Page) =>
	hoverAction(page, 'add-to-clipboard-hover-button');
export const ophanAction = (page: Page) =>
	hoverAction(page, 'ophan-hover-button');
export const hoverOverCard = (page: Page, scope: Locator, title: string) =>
	scope.locator(cardHeadline(page, title)).hover();
