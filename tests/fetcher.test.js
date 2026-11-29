
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { requestPage } = require('../src/http-request');

test('Aborts a real HTTP request when its signal is aborted', {
    timeout: 5000,
}, async (t) => {
    let notifyRequestReceived;
    let notifyResponseClosed;

    const requestReceived = new Promise((resolve) => {
        notifyRequestReceived = resolve;
    });

    const responseClosed = new Promise((resolve) => {
        notifyResponseClosed = resolve;
    });

    const server = http.createServer((req, res) => {
        notifyRequestReceived();

        res.on('close', () => {
            notifyResponseClosed();
        });

        // Deliberately keep the response open.
    });

    await new Promise((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    t.after(async () => {
        await new Promise((resolve) => {
            server.close(resolve);
        });
    });

    const port = server.address().port;
    const controller = new AbortController();

    const requestPromise = requestPage({
        url: new URL(`http://127.0.0.1:${port}/`),
        address: '127.0.0.1',
        family: 4,
    }, {
        timeout: 4000,
        maxBytes: 1024 * 1024,
        signal: controller.signal,
    });

    await requestReceived;

    controller.abort(new Error('TEST_ABORT'));

    await assert.rejects(requestPromise);

    await responseClosed;
});


test('Returns redirect responses without following them', async (t) => {
    let requestCount = 0;

    const server = http.createServer((req, res) => {
        requestCount++;

        res.writeHead(302, {
            Location: 'http://127.0.0.1:9999/private',
        });

        res.end();
    });

    await new Promise((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    t.after(async () => {
        await new Promise((resolve) => {
            server.close(resolve);
        });
    });

    const port = server.address().port;

    const response = await requestPage({
        url: new URL(`http://127.0.0.1:${port}/`),
        address: '127.0.0.1',
        family: 4,
    });

    assert.equal(response.statusCode, 302);
    assert.equal(response.headers.location, 'http://127.0.0.1:9999/private');
    assert.equal(requestCount, 1);
});

test('Uses the previously validated IP instead of resolving DNS again', async (t) => {
    let receivedHost;

    const server = http.createServer((req, res) => {
        receivedHost = req.headers.host;

        res.writeHead(200, {
            'Content-Type': 'text/plain',
        });

        res.end('DNS pinning works');
    });

    await new Promise((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });

    t.after(async () => {
        await new Promise((resolve) => {
            server.close(resolve);
        });
    });

    const port = server.address().port;

    // This hostname is deliberately non-resolvable.
    // The request must use the supplied IP instead.
    const target = {
        url: new URL(`http://scanner-test.invalid:${port}/`),
        address: '127.0.0.1',
        family: 4,
    };

    const response = await requestPage(target);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.toString(), 'DNS pinning works');

    // The original hostname must remain in the HTTP Host header.
    assert.equal(receivedHost, `scanner-test.invalid:${port}`);
});
