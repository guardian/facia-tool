import * as authedAjax from 'modules/authed-ajax';
import _ from 'underscore';

export default function (url) {
    return authedAjax.request({
        url: '/api/open-graph?url=' + encodeURIComponent(url),
        type: 'GET',
        dataType: 'json'
    })
    .then(response => {
        const map = {
            title: response.title == null ? undefined : _.escape(response.title)
        };
        if (response.description) {
            map.description = _.escape(response.description);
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
