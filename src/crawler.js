
const { fetchPage } = require('./fetcher');
const { parseLinks } = require('./parser');
const { resolveTarget } = require('./security');

async function crawl(startUrl, options = {}) {
    const maxPages = options.maxPages ?? 50;
    const maxDepth = options.maxDepth ?? 2;
    const signal = options.signal;

    if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 500) {
        throw new Error('maxPages must be between 1 and 500');
    }

    if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 10) {
        throw new Error('maxDepth must be between 0 and 10');
    }

    if (signal?.aborted) {
        throw signal.reason || new Error('Scan aborted');
    }

    const validatedTarget = await resolveTarget(startUrl);
    const start = validatedTarget.url;
    const origin = start.origin;
    const fetch = options.fetchPage ?? fetchPage;

    const visited = new Set();
    const queued = new Set([start.href]);
    const routes = new Set();
    const queue = [{ url: start.href, depth: 0 }];

    while (queue.length > 0 && visited.size < maxPages) {
        if (signal?.aborted) {
            throw signal.reason || new Error('Scan aborted');
        }

        const current = queue.shift();
        queued.delete(current.url);

        if (visited.has(current.url)) continue;

        visited.add(current.url);

        try {
            const response = await fetch(current.url, { signal });

            if (signal?.aborted) {
                throw signal.reason || new Error('Scan aborted');
            }

            const contentType = response.headers['content-type'] || '';

            if (!contentType.includes('text/html')) continue;

            routes.add(current.url);

            const html = response.body.toString('utf8');
            const links = parseLinks(html, current.url);

            if (current.depth >= maxDepth) continue;

            for (const link of links) {
                if (signal?.aborted) {
                    throw signal.reason || new Error('Scan aborted');
                }

                const url = new URL(link);

                if (!['http:', 'https:'].includes(url.protocol)) continue;
                if (url.origin !== origin) continue;
                if (url.username || url.password) continue;

                url.hash = '';

                const normalizedUrl = url.href;

                if (visited.has(normalizedUrl) || queued.has(normalizedUrl)) continue;

                if (visited.size + queued.size >= maxPages) break;

                queued.add(normalizedUrl);
                queue.push({
                    url: normalizedUrl,
                    depth: current.depth + 1,
                });
            }
        } catch (error) {
            if (signal?.aborted) {
                throw signal.reason || error;
            }

            if (current.depth === 0) throw error;

            if (options.onError) {
                options.onError(error, current.url);
            }
        }
    }

    if (signal?.aborted) {
        throw signal.reason || new Error('Scan aborted');
    }

    return {
        startUrl: start.href,
        pagesVisited: visited.size,
        routes: [...routes],
    };
}

module.exports = { crawl };
