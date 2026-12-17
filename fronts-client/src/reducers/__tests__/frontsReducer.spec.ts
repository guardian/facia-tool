import reducer from '../frontsReducer';
import {
	fetchLastPressedSuccess,
	recordVisibleArticles,
} from '../../actions/Fronts';

describe('Fronts actions/reducer', () => {
	describe('FRONTS_CONFIG_RECEIVED', () => {});
	describe('FETCH_LAST_PRESSED_SUCCESS', () => {
		it('should update the state with the last press date for the given front', () => {
			const newState = reducer(
				undefined,
				fetchLastPressedSuccess('exampleId', '2018-05-24T09:42:20.580Z'),
			);
			expect(newState.lastPressed.exampleId).toBe('2018-05-24T09:42:20.580Z');
		});
	});
	describe('FETCH_VISIBLE_ARTICLES_SUCCESS', () => {
		it('should update visibility when only the desktop count changes', () => {
			const initialState = reducer(
				undefined,
				recordVisibleArticles('c1', { desktop: 4, mobile: 4 }, 'draft'),
			);
			const newState = reducer(
				initialState,
				recordVisibleArticles('c1', { desktop: 6, mobile: 4 }, 'draft'),
			);
			expect(newState.collectionVisibility.draft.c1).toEqual({
				desktop: 6,
				mobile: 4,
			});
		});
	});
});
