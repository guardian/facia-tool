import { reEstablishSession } from 'panda-session';
import notifications from './notifications';
import Raven from 'raven-js';
import { record } from './perfTelemetry';

const reauthUrl = '/login/status';
const reauthErrorMessage =
	"We couldn't log you back in. Your changes may not be saved. " +
	`Please <a href="${window.location.href}" target="_self">log in again</a> to reauthenticate.`;

const AUTH_ERROR_STATUS_CODES = [401, 419];

/**
 * Make a fetch request with Panda authentication.
 *
 * @rejects {Response} If the response status isn't 2XX/3XX.
 * @rejects {Error} If fetch throws.
 */
const pandaFetch = (
	url: string,
	options: RequestInit = {},
	count: number = 0,
): Promise<Response> =>
	new Promise(
		async (resolve: (r: Response) => any, reject: (e: any) => any) => {
			try {
				const response = await fetch(url, {
					...options,
					credentials: 'same-origin',
				});

				if (AUTH_ERROR_STATUS_CODES.includes(response.status) && count < 1) {
					try {
						await reEstablishSession(reauthUrl, 5000);
						const res2 = await pandaFetch(url, options, count + 1);
						return resolve(res2);
					} catch (e) {
						if (
							!(e as Response).status ||
							AUTH_ERROR_STATUS_CODES.includes((e as Response).status)
						) {
							notifications.notify({
								message: reauthErrorMessage,
								level: 'error',
							});
							Raven.captureException(`'Auth issue' banner presented to user`, {
								extra: {
									response: e,
								},
							});
						}
						return reject(
							isError(e) ? `Auth Issue (${e ? e.toString() : ''})` : e,
						);
					}
				} else if (response.status < 200 || response.status >= 300) {
					if (count < 1 || !AUTH_ERROR_STATUS_CODES.includes(response.status)) {
						Raven.captureException(
							`'Request failed' because... ${response.status} ${response.statusText}`,
							{
								extra: {
									response,
								},
							},
						);
					}
					return reject(response);
				}

				return resolve(response);
			} catch (error) {
				// notifications.notify({
				//   message:
				//     'Connection issue occurred. Your changes may not be saved. Please wait or reload the page.',
				//   level: 'error',
				// });
				Raven.captureException(
					`'Connection issue' banner OUGHT TO BE presented to user`,
					{
						extra: {
							error,
						},
					},
				);
				return reject(`Connection Issue (${error ? error.toString() : ''})`);
			}
		},
	);

function isError(possibleError: any): possibleError is Error {
	return possibleError != undefined && possibleError.message !== undefined;
}

// Ids are replaced so that requests to the same endpoint group together in the logs.
// Front and collection ids are not numeric or hex, so these routes are listed explicitly.
export const toUrlPattern = (url: string) =>
	url
		.split('?')[0]
		.replace(
			/^\/(front\/lastmodified|collection\/publish|collection\/v2Discard)\/.+/,
			'/$1/:id',
		)
		.replace(/\/([0-9a-f-]{8,}|\d+)(?=\/|$)/gi, '/:id')
		.split('/')
		.slice(0, 5)
		.join('/');

export default async (url: string, body: RequestInit = {}) => {
	const start = performance.now();
	let status: number | string = 'error';
	try {
		const response = await pandaFetch(url, body);
		status = response.status;
		return response;
	} catch (e) {
		status = (e as Response).status || 'error';
		throw e;
	} finally {
		record('api_request', {
			urlPattern: toUrlPattern(url),
			method: (body.method || 'GET').toUpperCase(),
			status,
			durationMs: Math.round(performance.now() - start),
		});
	}
};
