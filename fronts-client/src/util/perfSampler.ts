import {
	isPerfEnabled,
	record,
	setContextProvider,
} from 'services/perfTelemetry';
import { readMemoryFields } from 'util/perfObservers';
import type { State } from 'types/State';

const SAMPLE_INTERVAL_MS = 30000;

const getFrontsCount = (state: State) =>
	state.editor.frontIdsByPriority
		? Object.values(state.editor.frontIdsByPriority).reduce(
				(total, ids) => total + ids.length,
				0,
			)
		: 0;

/**
 * Attaches the number of open fronts and clipboard cards to every record, and
 * periodically records heap and DOM size so growth can be compared with them.
 */
const startPerfSampler = (store: { getState: () => State }) => {
	if (!isPerfEnabled()) {
		return;
	}
	const context = () => ({
		openFronts: getFrontsCount(store.getState()),
		clipboardCards: (store.getState().clipboard || []).length,
		cardsInStore: Object.keys(store.getState().cards || {}).length,
	});
	setContextProvider(context);
	window.setInterval(
		() => record('memory_sample', readMemoryFields()),
		SAMPLE_INTERVAL_MS,
	);
};

export { startPerfSampler };
