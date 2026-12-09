import pandaFetch from 'services/pandaFetch';
import escape from 'lodash/escape';
import { attemptFriendlyErrorMessage } from './error';

interface OpenGraphData {
	title: string | undefined;
	description: string | undefined;
	siteName: string | undefined;
}

export default async function (url: string): Promise<OpenGraphData> {
	try {
		const response = await pandaFetch(
			'/api/open-graph?url=' + encodeURIComponent(url),
		);
		const graph: {
			title: string | null;
			description: string | null;
			siteName: string | null;
		} = await response.json();
		return {
			title: graph.title === null ? undefined : escape(graph.title),
			description:
				graph.description === null ? undefined : escape(graph.description),
			siteName: graph.siteName ?? undefined,
		};
	} catch (error) {
		throw new Error(
			`Unable to fetch ${url}: ${attemptFriendlyErrorMessage(error)}`,
		);
	}
}
