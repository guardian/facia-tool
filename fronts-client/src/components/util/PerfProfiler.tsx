import React, { Profiler, ProfilerOnRenderCallback } from 'react';
import { isPerfEnabled, record } from 'services/perfTelemetry';

const SLOW_COMMIT_MS = 16;

const onRender: ProfilerOnRenderCallback = (
	id,
	phase,
	actualDuration,
	baseDuration,
) => {
	if (actualDuration >= SLOW_COMMIT_MS) {
		record('slow_render', {
			component: id,
			phase,
			durationMs: Math.round(actualDuration),
			baseDurationMs: Math.round(baseDuration),
		});
	}
};

/** Reports slow React commits for the wrapped subtree, when sampling is on. */
const PerfProfiler = ({
	id,
	children,
}: {
	id: string;
	children: React.ReactNode;
}) =>
	isPerfEnabled() ? (
		<Profiler id={id} onRender={onRender}>
			{children}
		</Profiler>
	) : (
		<>{children}</>
	);

export default PerfProfiler;
