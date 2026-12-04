import { Middleware } from 'redux';
import { isPerfEnabled, record } from 'services/perfTelemetry';

const SLOW_ACTION_MS = 16;
const SUMMARY_INTERVAL_MS = 30000;

interface ActionStats {
	count: number;
	totalMs: number;
	maxMs: number;
}

let stats: Record<string, ActionStats> = {};

const flushSummary = () => {
	Object.entries(stats).forEach(([actionType, { count, totalMs, maxMs }]) =>
		record('action_summary', {
			actionType,
			count,
			totalMs: Math.round(totalMs),
			maxMs: Math.round(maxMs),
		}),
	);
	stats = {};
};

/**
 * Times how long each dispatch takes to run through the rest of the middleware
 * chain and the reducers. Redux runs subscribers synchronously inside the
 * dispatch, so this includes the react-redux notifications that start renders.
 */
const perfMiddleware: Middleware = () => {
	if (isPerfEnabled()) {
		window.setInterval(flushSummary, SUMMARY_INTERVAL_MS);
	}
	return (next) => (action) => {
		if (!isPerfEnabled()) {
			return next(action);
		}
		const start = performance.now();
		const result = next(action);
		const durationMs = performance.now() - start;
		const actionType = typeof action === 'function' ? 'thunk' : action.type;

		const current = stats[actionType] || { count: 0, totalMs: 0, maxMs: 0 };
		stats[actionType] = {
			count: current.count + 1,
			totalMs: current.totalMs + durationMs,
			maxMs: Math.max(current.maxMs, durationMs),
		};

		if (durationMs >= SLOW_ACTION_MS) {
			record('slow_action', {
				actionType,
				durationMs: Math.round(durationMs),
			});
		}
		return result;
	};
};

export default perfMiddleware;
