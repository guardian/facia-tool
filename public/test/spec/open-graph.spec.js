import openGraph from 'utils/open-graph';
import * as mockjax from 'test/utils/mockjax';

describe('Open Graph', function () {
    beforeEach(function () {
        this.scope = mockjax.scope();
    });
    afterEach(function () {
        this.scope.clear();
    });

    it('fetches data from open graph - off site', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 200,
            responseText: { title: 'oddly shaped fruit', description: 'elongated and yellow', siteName: 'fruit' }
        });

        openGraph('offSite').then(response => {
            expect(response).toEqual({
                title: 'oddly shaped fruit',
                description: 'elongated and yellow',
                siteName: 'fruit'
            });
        })
        .then(() => done())
        .catch(done.fail);
    });

    it('uses the returned title and site name fallback - off site', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 200,
            responseText: { title: 'Banana', description: null, siteName: 'offsite.com' }
        });

        openGraph('http://www.offsite.com/page').then(response => {
            expect(response).toEqual({
                title: 'Banana',
                siteName: 'offsite.com'
            });
        })
        .then(() => done())
        .catch(done.fail);
    });

    it('fetches data from site - guardian', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 200,
            responseText: { title: 'the Guardian', description: null, siteName: null }
        });

        openGraph('http://theguardian.com/page').then(response => {
            expect(response).toEqual({
                title: 'the Guardian'
            });
        })
        .then(() => done())
        .catch(done.fail);
    });

    it('handles failures', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 404,
            responseText: 'Unable to fetch page'
        });

        openGraph('http://theguardian.com/page')
        .then(done.fail)
        .catch(error => {
            expect(error.message).toMatch(/unable to fetch/i);
            done();
        });
    });

    it('escapes untrusted metadata for HTML-rendered fields', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 200,
            responseText: {
                title: '<img src=x onerror=alert(1)>',
                description: '<script>alert(1)</script>',
                siteName: 'Example'
            }
        });

        openGraph('https://example.com').then(response => {
            expect(response.title).toBe('&lt;img src=x onerror=alert(1)&gt;');
            expect(response.description).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
        }).then(() => done()).catch(done.fail);
    });

    it('keeps quotes readable while escaping markup', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 200,
            responseText: {
                title: 'The "example" isn\'t unsafe <img src=x>',
                description: 'It hasn\'t changed',
                siteName: 'Example'
            }
        });

        openGraph('https://example.com').then(response => {
            expect(response.title).toBe('The "example" isn\'t unsafe &lt;img src=x&gt;');
            expect(response.description).toBe('It hasn\'t changed');
        }).then(() => done()).catch(done.fail);
    });
});
