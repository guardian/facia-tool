import { record } from 'services/perfTelemetry';
import perfMiddleware from '../perfMiddleware';

jest.mock('services/perfTelemetry', () => ({
	isPerfEnabled: () => true,
	record: jest.fn(),
}));

describe('perfMiddleware', () => {
	beforeEach(() => jest.useFakeTimers());
	afterEach(() => jest.clearAllMocks());

	const run = (action: any, next: (a: any) => any) =>
		perfMiddleware({} as any)(next)(action);

	it('passes the action on and returns the result', () => {
		expect(run({ type: 'A' }, () => 'result')).toBe('result');
	});

	it('records slow actions only', () => {
		const nowSpy = jest.spyOn(performance, 'now');
		nowSpy.mockReturnValueOnce(0).mockReturnValueOnce(5);
		run({ type: 'FAST' }, () => undefined);
		nowSpy.mockReturnValueOnce(0).mockReturnValueOnce(50);
		run({ type: 'SLOW' }, () => undefined);

		expect(record).toHaveBeenCalledTimes(1);
		expect(record).toHaveBeenCalledWith('slow_action', {
			actionType: 'SLOW',
			durationMs: 50,
		});
	});

	it('flushes a summary per action type', () => {
		run({ type: 'SUMMARISED' }, () => undefined);
		run({ type: 'SUMMARISED' }, () => undefined);
		jest.advanceTimersByTime(30000);

		expect(record).toHaveBeenCalledWith(
			'action_summary',
			expect.objectContaining({ actionType: 'SUMMARISED', count: 2 }),
		);
	});
});
