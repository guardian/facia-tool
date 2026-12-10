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

    it('escapes markup in HTML-rendered fields', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 200,
            responseText: {
                title: '<strong>Headline</strong>',
                description: '<em>Description</em>',
                siteName: 'Example'
            }
        });

        openGraph('https://example.com').then(response => {
            expect(response.title).toBe('&lt;strong&gt;Headline&lt;/strong&gt;');
            expect(response.description).toBe('&lt;em&gt;Description&lt;/em&gt;');
        }).then(() => done()).catch(done.fail);
    });

    it('keeps quotes readable while escaping markup', function (done) {
        this.scope({
            url: '/api/open-graph*',
            status: 200,
            responseText: {
                title: 'The "example" isn\'t plain <strong>text</strong>',
                description: 'It hasn\'t changed',
                siteName: 'Example'
            }
        });

        openGraph('https://example.com').then(response => {
            expect(response.title).toBe('The "example" isn\'t plain &lt;strong&gt;text&lt;/strong&gt;');
            expect(response.description).toBe('It hasn\'t changed');
        }).then(() => done()).catch(done.fail);
    });
});
