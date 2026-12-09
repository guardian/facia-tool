/**
 * Sampled performance telemetry. Records are buffered and posted in batches to
 * `/perf/log`, where the backend writes each one as a structured log line.
 *
 * Sampling is decided once per browser session and kept in sessionStorage. Add `?perf=1` to the URL, or
 * set `localStorage.perf = '1'`, to force it on for an investigation session.
 */

const ENDPOINT = '/perf/log';
const SAMPLE_RATE = 0.05;
const FLUSH_INTERVAL_MS = 10000;
const MAX_BATCH = 100;
const MAX_BUFFER = 1000;

type Scalar = string | number | boolean;
type PerfFields = Record<string, Scalar | undefined>;

const SESSION_KEY = 'perfSessionId';
const SAMPLED_KEY = 'perfSampled';

const randomValues = (count: number) =>
	window.crypto.getRandomValues(new Uint32Array(count));

const isForced = (): boolean => {
	try {
		return (
			new URLSearchParams(window.location.search).get('perf') === '1' ||
			window.localStorage.getItem('perf') === '1'
		);
	} catch (e) {
		return false;
	}
};

const rollSampling = () => randomValues(1)[0] / 2 ** 32 < SAMPLE_RATE;

// Stored with the session id so that a reload doesn't re-roll the decision and
// leave a session partly sampled.
const decideSampling = (): boolean => {
	if (isForced()) {
		return true;
	}
	try {
		const existing = window.sessionStorage.getItem(SAMPLED_KEY);
		if (existing !== null) {
			return existing === '1';
		}
		const decision = rollSampling();
		window.sessionStorage.setItem(SAMPLED_KEY, decision ? '1' : '0');
		return decision;
	} catch (e) {
		// Storage can be unavailable; sample for this page load only.
		return rollSampling();
	}
};

const getSessionId = (): string => {
	try {
		const existing = window.sessionStorage.getItem(SESSION_KEY);
		if (existing) {
			return existing;
		}
		const id = Array.from(randomValues(2), (n) => n.toString(36)).join('');
		window.sessionStorage.setItem(SESSION_KEY, id);
		return id;
	} catch (e) {
		return 'unknown';
	}
};

const sessionId = getSessionId();
const sampled = decideSampling();
let buffer: Array<Record<string, Scalar>> = [];
let timer: number | undefined;
let contextProvider: () => PerfFields = () => ({});
let started = false;

const isPerfEnabled = () => sampled && started;

/**
 * Nothing is recorded until this is called, so instrumentation can be added
 * to the app without taking effect until the app opts in at startup.
 */
const startPerfTelemetry = () => {
	if (!sampled || started) {
		return;
	}
	started = true;
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'hidden') {
			flush();
		}
	});
};

/** Adds shared fields (open fronts, clipboard size etc.) to every record. */
const setContextProvider = (provider: () => PerfFields) => {
	contextProvider = provider;
};

const removeUndefined = (fields: PerfFields) =>
	Object.entries(fields).reduce(
		(acc, [key, value]) =>
			value === undefined ? acc : { ...acc, [key]: value },
		{} as Record<string, Scalar>,
	);

const flush = () => {
	if (buffer.length === 0) {
		return;
	}
	const records = buffer.slice(0, MAX_BATCH);
	buffer = buffer.slice(MAX_BATCH);
	const body = JSON.stringify({ records });
	// Not pandaFetch: the telemetry must not be timed or retried by itself.
	// keepalive lets the request finish while the page is closing. Failures are
	// ignored, including synchronous ones, so telemetry can never break the app.
	try {
		fetch(ENDPOINT, {
			method: 'POST',
			body,
			headers: { 'Content-Type': 'application/json' },
			credentials: 'same-origin',
			keepalive: true,
		}).catch(() => undefined);
	} catch (e) {
		// Intentionally ignored.
	}
	if (buffer.length > 0) {
		flush();
	}
};

const record = (type: string, fields: PerfFields = {}) => {
	if (!isPerfEnabled()) {
		return;
	}
	if (buffer.length >= MAX_BUFFER) {
		return;
	}
	buffer.push({
		...removeUndefined(contextProvider()),
		...removeUndefined(fields),
		type,
		sessionId,
		ts: Date.now(),
	});
	if (timer === undefined) {
		timer = window.setTimeout(() => {
			timer = undefined;
			flush();
		}, FLUSH_INTERVAL_MS);
	}
};

/**
 * Records how long it takes from now until the browser has painted, which
 * covers handlers, React rendering and layout triggered by the current event.
 */
const measureToNextPaint = (type: string, fields: PerfFields = {}) => {
	if (!isPerfEnabled()) {
		return;
	}
	const start = performance.now();
	requestAnimationFrame(() =>
		setTimeout(
			() =>
				record(type, {
					...fields,
					durationMs: Math.round(performance.now() - start),
				}),
			0,
		),
	);
};

export {
	isPerfEnabled,
	startPerfTelemetry,
	setContextProvider,
	record,
	measureToNextPaint,
	flush,
	PerfFields,
};
