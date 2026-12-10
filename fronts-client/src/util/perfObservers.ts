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

// Browsers paint less often during a native drag, so nearly every dragover,
// dragenter and dragleave event is slow without the app being at fault. They
// are summarised once per drag rather than recorded individually, along with
// the long tasks seen meanwhile.
const DRAG_EVENTS = ['dragover', 'dragenter', 'dragleave'];
type DragSummary = {
	slowEvents: number;
	maxDurationMs: number;
	maxProcessingMs: number;
	longTasks: number;
};

const createDragTracker = () => {
	let summary: DragSummary | undefined;

	return {
		addSlowEvent: (durationMs: number, processingMs: number) => {
			summary = summary || {
				slowEvents: 0,
				maxDurationMs: 0,
				maxProcessingMs: 0,
				longTasks: 0,
			};
			summary.slowEvents++;
			summary.maxDurationMs = Math.max(summary.maxDurationMs, durationMs);
			summary.maxProcessingMs = Math.max(summary.maxProcessingMs, processingMs);
		},
		addLongTask: () => {
			if (summary) {
				summary.longTasks++;
			}
		},
		flush: () => {
			if (summary) {
				record('drag_summary', summary);
				summary = undefined;
			}
		},
	};
};

const dragTracker = createDragTracker();

/**
 * Long tasks and long animation frames show main-thread blocking, and event
 * timing entries give the input-to-next-paint latency that INP is based on.
 */
const startPerfObservers = () => {
	if (!isPerfEnabled()) {
		return;
	}

	observe('longtask', (entry) => {
		dragTracker.addLongTask();
		record('long_task', { durationMs: round(entry.duration) });
	});

	document.addEventListener('dragend', dragTracker.flush);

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
		(entry) => {
			const durationMs = round(entry.duration);
			const processingMs = round(entry.processingEnd - entry.processingStart);
			if (DRAG_EVENTS.includes(entry.name)) {
				dragTracker.addSlowEvent(durationMs, processingMs);
				return;
			}
			record('slow_event', {
				eventName: entry.name,
				durationMs,
				processingMs,
				target: entry.target && entry.target.nodeName,
			});
		},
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
