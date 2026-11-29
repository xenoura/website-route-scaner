
const http = require('node:http');
const https = require('node:https');

async function requestPage(target, options = {}) {
    const { url, address, family } = target;
    const {
        timeout = 10000,
        maxBytes = 1024 * 1024,
        signal,
    } = options;

    const transport = url.protocol === 'https:' ? https : http;

    return new Promise((resolve, reject) => {
        let settled = false;

        function fail(error) {
            if (settled) return;
            settled = true;
            reject(error);
        }

        const request = transport.request(url, {
            method: 'GET',
            signal,
            lookup: (_hostname, lookupOptions, callback) => {
                if (lookupOptions?.all) {
                    callback(null, [{ address, family }]);
                } else {
                    callback(null, address, family);
                }
            },
            ...(url.protocol === 'https:' && {
                servername: url.hostname,
                rejectUnauthorized: true,
            }),
            maxHeaderSize: 16 * 1024,
            headers: {
                'User-Agent': 'WebsiteRouteScanner/1.0',
                'Accept': 'text/html,application/xhtml+xml',
                'Accept-Encoding': 'identity',
            },
        }, (response) => {
            const statusCode = response.statusCode || 0;
            const headers = response.headers;

            // Redirects are returned to the caller, which validates the
            // target through resolveTarget before requesting it.
            if (statusCode >= 300 && statusCode < 400) {
                response.resume();

                if (!settled) {
                    settled = true;
                    resolve({
                        statusCode,
                        headers,
                        body: Buffer.alloc(0),
                        url: url.href,
                    });
                }
                return;
            }

            const contentLength = Number(headers['content-length']);

            if (Number.isFinite(contentLength) && contentLength > maxBytes) {
                response.destroy();
                fail(new Error('Response exceeds size limit'));
                return;
            }

            const chunks = [];
            let received = 0;

            response.on('data', (chunk) => {
                received += chunk.length;

                if (received > maxBytes) {
                    response.destroy();
                    request.destroy();
                    fail(new Error('Response exceeds size limit'));
                    return;
                }

                chunks.push(chunk);
            });

            response.on('end', () => {
                if (settled) return;
                settled = true;

                resolve({
                    statusCode,
                    headers,
                    body: Buffer.concat(chunks),
                    url: url.href,
                });
            });

            response.on('error', fail);
        });

        request.setTimeout(timeout, () => {
            request.destroy(new Error('Request timed out'));
        });

        request.on('error', fail);
        request.end();
    });
}

module.exports = { requestPage };
