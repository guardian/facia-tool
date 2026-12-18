import { CapiArticle } from '../types/Capi';
import { Card, VariantId, Test } from '../types/Collection';

export const isActiveTest = (test: Test) =>
	!test.hasManuallyEndedOnThisTrail &&
	!!test.expiryDate &&
	test.expiryDate > Date.now();

const isDraftTest = (test: Test) =>
	!test.hasManuallyEndedOnThisTrail && typeof test.expiryDate === 'undefined';

export const hasActiveAbTestOnCard = (card: Card | undefined) =>
	!!card?.tests?.some(isActiveTest);

// A Composer article A/B test is in progress once it has started and not ended
export const hasActiveArticleAbTest = (
	article: Pick<CapiArticle, 'abTests'> | undefined,
) => !!article?.abTests?.some((test) => !!test.started && !test.ended);

export const findActiveOrDraftTest = (card: Card) =>
	card.tests?.find((test) => isActiveTest(test) || isDraftTest(test));

export type AbTestHeadlineErrorType = 'duplicate' | 'incomplete';
/**
 * Validates the headline A/B test (if any) on a card. Returns:
 *  - 'incomplete' when either variant headline is missing, empty or
 *    whitespace-only
 *  - 'duplicate' when both variant headlines are identical
 *  - null when there is no active or draft test or the test is valid
 */
export const getCurrentAbTestHeadlineError = (
	card: Card,
): AbTestHeadlineErrorType | null => {
	const currentTest =
		card.tests?.find(isActiveTest) || card.tests?.find(isDraftTest);
	if (!currentTest) {
		return null;
	}

	const headlineA = normaliseHeadline(getVariantHeadline(currentTest, 'A'));
	const headlineB = normaliseHeadline(getVariantHeadline(currentTest, 'B'));

	if (!headlineA || !headlineB) {
		return 'incomplete';
	}

	if (headlineA === headlineB) {
		return 'duplicate';
	}

	return null;
};

// we can extend this in future to 'getVariantField'
export const getVariantHeadline = (
	test: Test | undefined,
	variantId: VariantId,
): string | undefined => {
	return test?.variantMeta.find((variant) => variant.id === variantId)?.meta
		.headline;
};

export const normaliseHeadline = (value?: string) =>
	value?.toLowerCase().trim();
