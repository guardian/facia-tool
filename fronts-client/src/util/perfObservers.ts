import { isPerfEnabled, record, PerfFields } from 'services/perfTelemetry';

const observe = (
	entryType: string,
	handle: (entry: any) => void,
	options: Record<string, unknown> = {},
) => {
	try {
		new PerformanceObserver((list) =>
			list.getEntries().forEach(handle),
		).observe({ type: entryType, buffered: true, ...options });
	} catch (e) {
		// The entry type is not supported by this browser.
	}
};

const round = (value: number) => Math.round(value);

/**
 * Long tasks and long animation frames show main-thread blocking, and event
 * timing entries give the input-to-next-paint latency that INP is based on.
 */
const startPerfObservers = () => {
	if (!isPerfEnabled()) {
		return;
	}

	observe('longtask', (entry) =>
		record('long_task', { durationMs: round(entry.duration) }),
	);

	// Chrome only. The scripts give us the source of the blocking work.
	observe('long-animation-frame', (entry) => {
		const script = (entry.scripts || [])[0] || {};
		record('long_animation_frame', {
			durationMs: round(entry.duration),
			blockingMs: round(entry.blockingDuration || 0),
			scriptSource: script.sourceURL,
			scriptFunction: script.sourceFunctionName,
			invoker: script.invoker,
		});
	});

	observe(
		'event',
		(entry) =>
			record('slow_event', {
				eventName: entry.name,
				durationMs: round(entry.duration),
				processingMs: round(entry.processingEnd - entry.processingStart),
				target: entry.target && entry.target.nodeName,
			}),
		{ durationThreshold: 100 },
	);

	observe('largest-contentful-paint', (entry) =>
		record('lcp', { durationMs: round(entry.startTime) }),
	);
};

// Chrome only, and approximate. Browsers that lack these omit the fields.
const readMemoryFields = (): PerfFields => ({
	heapUsedMb:
		(performance as any).memory &&
		round((performance as any).memory.usedJSHeapSize / 1048576),
	domNodes: document.getElementsByTagName('*').length,
});

export { startPerfObservers, readMemoryFields };
