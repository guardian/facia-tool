import * as authedAjax from 'modules/authed-ajax';
import _ from 'underscore';

function escapeMetadata(value) {
    return _.escape(value).replace(/&#x27;/g, '\'').replace(/&quot;/g, '"');
}

export default function (url) {
    return authedAjax.request({
        url: '/api/open-graph?url=' + encodeURIComponent(url),
        type: 'GET',
        dataType: 'json'
    })
    .then(response => {
        const map = {
            title: response.title == null ? undefined : escapeMetadata(response.title)
        };
        if (response.description) {
            map.description = escapeMetadata(response.description);
        }
        if (response.siteName) {
            map.siteName = response.siteName;
        }

        return map;
    })
    .catch(ex => {
        throw new Error(`Unable to fetch ${url} \n ${ex.statusText || ex.message}`);
    });
}
