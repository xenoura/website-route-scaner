
const test = require('node:test');
const assert = require('node:assert/strict');

const { crawl } = require('../src/crawler');

function mockPage(html = '') {
    return {
        statusCode: 200,
        headers: {
            'content-type': 'text/html; charset=utf-8',
        },
        body: Buffer.from(html),
    };
}

const START_URL = 'https://1.1.1.1/';

test('Crawls pages on the same origin', async () => {
    const result = await crawl(START_URL, {
        fetchPage: async (url) => {
            if (url === START_URL) {
                return mockPage('<a href="/about">About</a>');
            }

            return mockPage('');
        },
    });

    assert.equal(result.routes.length, 2);
    assert.ok(result.routes.includes(START_URL));
    assert.ok(result.routes.includes('https://1.1.1.1/about'));
});

test('Does not crawl beyond maxDepth', async () => {
    const result = await crawl(START_URL, {
        maxDepth: 0,
        fetchPage: async () => mockPage('<a href="/about">About</a>'),
    });

    assert.equal(result.pagesVisited, 1);
    assert.equal(result.routes.length, 1);
});

test('Respects maxPages', async () => {
    const result = await crawl(START_URL, {
        maxPages: 2,
        fetchPage: async () => mockPage(
            '<a href="/one">One</a><a href="/two">Two</a>'
        ),
    });

    assert.equal(result.pagesVisited, 2);
    assert.equal(result.routes.length, 2);
});

test('Allows up to 2000 pages and rejects larger limits', async () => {
    await assert.rejects(
        crawl(START_URL, { maxPages: 2001 }),
        /maxPages must be between 1 and 2000/
    );

    const links = Array.from(
        { length: 2000 },
        (_, index) => `<a href="/page-${index}">Page ${index}</a>`
    ).join('');

    const result = await crawl(START_URL, {
        maxPages: 2000,
        fetchPage: async (url) => (
            url === START_URL ? mockPage(links) : mockPage('')
        ),
    });

    assert.equal(result.pagesVisited, 2000);
});

test('Does not visit duplicate links', async () => {
    let fetchCount = 0;

    const result = await crawl(START_URL, {
        fetchPage: async (url) => {
            fetchCount++;

            if (url === START_URL) {
                return mockPage(
                    '<a href="/about">About</a>' +
                    '<a href="/about">About again</a>'
                );
            }

            return mockPage('');
        },
    });

    assert.equal(fetchCount, 2);
    assert.equal(result.routes.length, 2);
});

test('Continues after a page fails', async () => {
    const errors = [];

    const result = await crawl(START_URL, {
        fetchPage: async (url) => {
            if (url === START_URL) {
                return mockPage(
                    '<a href="/broken">Broken</a>' +
                    '<a href="/good">Good</a>'
                );
            }

            if (url.endsWith('/broken')) {
                throw new Error('Page unavailable');
            }

            return mockPage('');
        },

        onError: (error, url) => {
            errors.push({ error, url });
        },
    });

    assert.ok(result.routes.includes(START_URL));
    assert.ok(result.routes.includes('https://1.1.1.1/good'));
    assert.equal(errors.length, 1);
});

test('Rejects private starting URLs before fetching', async () => {
    let fetchCalled = false;

    await assert.rejects(
        crawl('http://127.0.0.1', {
            fetchPage: async () => {
                fetchCalled = true;
                return mockPage('');
            },
        }),
        /public IPv4/
    );

    assert.equal(fetchCalled, false);
});

test('Aborts an in-progress crawl when its signal is aborted', async () => {
    const controller = new AbortController();

    let notifyFetchStarted;

    const fetchStarted = new Promise((resolve) => {
        notifyFetchStarted = resolve;
    });

    const scanPromise = crawl(START_URL, {
        signal: controller.signal,

        fetchPage: async (_url, { signal } = {}) => {
            return new Promise((resolve, reject) => {
                notifyFetchStarted();

                signal.addEventListener('abort', () => {
                    reject(signal.reason || new Error('Scan aborted'));
                }, { once: true });
            });
        },
    });

    await fetchStarted;

    controller.abort(new Error('SCAN_TIMEOUT'));

    await assert.rejects(scanPromise, /SCAN_TIMEOUT/);
});
