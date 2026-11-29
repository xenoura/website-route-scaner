
const test = require('node:test');
const assert = require('node:assert/strict');

const { crawl } = require('../src/crawler');
const { extractLocs } = require('../src/sitemap');

const START_URL = 'https://1.1.1.1/';

function html(body = '') {
    return {
        statusCode: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
        body: Buffer.from(body),
    };
}

test('Follows redirects to pages on the same site', async () => {
    const result = await crawl(START_URL, {
        fetchPage: async (url) => {
            if (url === START_URL) {
                return { statusCode: 301, headers: { location: '/new' }, body: Buffer.alloc(0) };
            }

            return html('');
        },
    });

    assert.deepEqual(result.routes, ['https://1.1.1.1/new']);
    assert.equal(result.pages[0].type, 'redirect');
    assert.equal(result.pages[0].status, 301);
});

test('Does not follow redirects to other sites', async () => {
    let fetched = [];

    const result = await crawl(START_URL, {
        fetchPage: async (url) => {
            fetched.push(url);

            if (url === START_URL) {
                return { statusCode: 302, headers: { location: 'https://8.8.8.8/' }, body: Buffer.alloc(0) };
            }

            return html('');
        },
    });

    assert.deepEqual(fetched, [START_URL]);
    assert.deepEqual(result.routes, []);
});

test('Treats www and non-www hosts as the same site', async () => {
    const result = await crawl('https://1.1.1.1/', {
        fetchPage: async () => html('<a href="https://www.1.1.1.1/x">x</a>'),
    });

    assert.equal(result.routes.length, 1);
});

test('Excludes error pages from routes but logs them', async () => {
    const result = await crawl(START_URL, {
        fetchPage: async (url) => {
            if (url === START_URL) {
                return html('<a href="/missing">m</a><a href="/broken">b</a>');
            }

            if (url.endsWith('/missing')) {
                return { statusCode: 404, headers: { 'content-type': 'text/html' }, body: Buffer.from('nope') };
            }

            return { statusCode: 500, headers: { 'content-type': 'text/html' }, body: Buffer.from('err') };
        },
    });

    assert.deepEqual(result.routes, [START_URL]);
    const statuses = result.pages.map((page) => page.status).sort();
    assert.deepEqual(statuses, [200, 404, 500]);
});

test('Adds sitemap URLs when enabled', async () => {
    const fetched = [];

    const result = await crawl(START_URL, {
        useSitemap: true,
        fetchPage: async (url) => {
            fetched.push(url);

            if (url.endsWith('/sitemap.xml')) {
                return {
                    statusCode: 200,
                    headers: { 'content-type': 'application/xml' },
                    body: Buffer.from('<urlset><url><loc>https://1.1.1.1/from-sitemap</loc></url></urlset>'),
                };
            }

            return html('');
        },
    });

    assert.ok(result.routes.includes('https://1.1.1.1/from-sitemap'));
});

test('Extracts URLs from sitemap loc entries', () => {
    const xml = '<urlset><url><loc> https://a.test/x?a=1&amp;b=2 </loc></url><url><loc>https://a.test/y</loc></url></urlset>';

    assert.deepEqual(extractLocs(xml), ['https://a.test/x?a=1&b=2', 'https://a.test/y']);
});
