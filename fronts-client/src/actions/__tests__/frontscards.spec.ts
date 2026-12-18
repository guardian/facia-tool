import configureMockStore from 'redux-mock-store';
import fetchMock from 'fetch-mock';
import thunk from 'redux-thunk';
import { createArticleEntitiesFromDrop } from '../Cards';
import { cardsReceived } from '../CardsCommon';
import { state as initialState } from 'fixtures/initialState';
import { capiArticle } from '../../fixtures/shared';
import { actionNames as externalArticleActionNames } from 'bundles/externalArticlesBundle';
import { createCard } from 'util/card';
import { RefDrop } from 'util/collectionUtils';

jest.mock('uuid/v4', () => () => 'card1');
const middlewares = [thunk];
const mockStore = configureMockStore(middlewares);
const idDrop = (id: string): RefDrop => ({ type: 'REF', data: id });

describe('Fronts cards actions', () => {
	const { confirm } = window;
	const localNow = Date.now;
	const localGetTime = Date.prototype.getTime;
	const mockNow = jest.fn(() => 1487076708000);
	beforeAll(() => {
		Date.prototype.getTime = mockNow;
		Date.now = mockNow;
	});
	afterAll(() => {
		(window as any).confirm = confirm;
		Date.prototype.getTime = localGetTime;
		Date.now = localNow;
	});
	afterEach(() => fetchMock.restore());
	describe('addCard', () => {
		it('should fetch an article and create a corresponding card representing an article', async () => {
			fetchMock.once('begin:/api/preview', {
				response: {
					results: [capiArticle],
				},
			});
			const store = mockStore(initialState);
			await store.dispatch(
				createArticleEntitiesFromDrop(
					idDrop('internal-code/page/5029528'),
				) as any,
			);
			const actions = store.getActions();
			expect(actions[0].type).toEqual(externalArticleActionNames.fetchSuccess);
			expect(actions[1]).toEqual(
				cardsReceived({
					card1: createCard('internal-code/page/5029528', false, {
						baselineCapiHeadline: capiArticle.fields.headline,
					}),
				}),
			);
		});
	});

	it('should not add a variant article of an article A/B test', async () => {
		fetchMock.once('begin:/api/preview', {
			response: {
				results: [{ ...capiArticle, isVariantOf: 'some/control' }],
			},
		});
		const store = mockStore(initialState);
		const card = await store.dispatch(
			createArticleEntitiesFromDrop(
				idDrop('internal-code/page/5029528'),
			) as any,
		);
		expect(card).toBeUndefined();
		const types = store.getActions().map((a: { type: string }) => a.type);
		expect(types).not.toContain(externalArticleActionNames.fetchSuccess);
		expect(types).not.toContain(cardsReceived({}).type);
	});
});
