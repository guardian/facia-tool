describe('perfTelemetry', () => {
	let fetchSpy: jest.SpyInstance;

	beforeEach(() => {
		window.history.replaceState({}, '', '/?perf=1');
		jest.resetModules();
		fetchSpy = jest.spyOn(window, 'fetch').mockResolvedValue({} as Response);
	});

	afterEach(() => {
		fetchSpy.mockRestore();
		window.history.replaceState({}, '', '/');
	});

	it('records nothing until it has been started', () => {
		const { record, flush, isPerfEnabled } = require('../perfTelemetry');

		record('test');
		flush();

		expect(isPerfEnabled()).toBe(false);
		expect(fetchSpy).not.toHaveBeenCalled();
	});

	it('does not throw when fetch throws synchronously', () => {
		fetchSpy.mockImplementation(() => {
			throw new Error('no route');
		});
		const { record, flush, startPerfTelemetry } = require('../perfTelemetry');

		startPerfTelemetry();
		record('test');
		expect(() => flush()).not.toThrow();
		expect(fetchSpy).toHaveBeenCalledTimes(1);
	});
});
