
const { fetchPage } = require('./fetcher');
const { parseLinks } = require('./parser');
const { resolveTarget } = require('./security');
const { loadSitemapUrls } = require('./sitemap');

// "www.example.com" and "example.com" are treated as the same site.
function siteName(hostname) {
    return hostname.toLowerCase().replace(/^www\./, '');
}

function isSameSite(url, site) {
    if (!['http:', 'https:'].includes(url.protocol)) return false;
    if (url.username || url.password) return false;
    return siteName(url.hostname) === site;
}

async function crawl(startUrl, options = {}) {
    const maxPages = options.maxPages ?? 50;
    const maxDepth = options.maxDepth ?? 2;
    const signal = options.signal;

    if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 2000) {
        throw new Error('maxPages must be between 1 and 2000');
    }

    if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 10) {
        throw new Error('maxDepth must be between 0 and 10');
    }

    if (signal?.aborted) {
        throw signal.reason || new Error('Scan aborted');
    }

    const validatedTarget = await resolveTarget(startUrl);
    const start = validatedTarget.url;
    const site = siteName(start.hostname);
    const fetch = options.fetchPage ?? fetchPage;

    const visited = new Set();
    const queued = new Set([start.href]);
    const routes = new Set();
    const pages = [];
    const queue = [{ url: start.href, depth: 0 }];

    function enqueue(link, depth) {
        const url = new URL(link);

        if (!isSameSite(url, site)) return;

        url.hash = '';

        const normalizedUrl = url.href;

        if (visited.has(normalizedUrl) || queued.has(normalizedUrl)) return;

        if (visited.size + queued.size >= maxPages) return;

        queued.add(normalizedUrl);
        queue.push({ url: normalizedUrl, depth });
    }

    if (options.useSitemap && maxDepth >= 1) {
        const sitemapUrls = await loadSitemapUrls(start, fetch, { signal });

        for (const link of sitemapUrls) {
            try {
                enqueue(link, 1);
            } catch {
                // Ignore malformed sitemap entries.
            }
        }
    }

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

            const status = response.statusCode;
            const location = response.headers.location;

            if (status >= 300 && status < 400 && location) {
                const target = new URL(location, current.url).href;

                pages.push({ url: current.url, status, type: 'redirect', location: target });
                enqueue(target, current.depth);
                continue;
            }

            const contentType = (response.headers['content-type'] || '').split(';')[0].trim();

            pages.push({ url: current.url, status, type: contentType || 'unknown' });

            if (status < 200 || status >= 300) continue;
            if (!contentType.includes('text/html')) continue;

            routes.add(current.url);

            if (current.depth >= maxDepth) continue;

            const html = response.body.toString('utf8');
            const links = parseLinks(html, current.url);

            for (const link of links) {
                if (signal?.aborted) {
                    throw signal.reason || new Error('Scan aborted');
                }

                try {
                    enqueue(link, current.depth + 1);
                } catch {
                    // Ignore malformed links.
                }
            }
        } catch (error) {
            if (signal?.aborted) {
                throw signal.reason || error;
            }

            if (current.depth === 0) throw error;

            pages.push({ url: current.url, status: null, type: 'error', error: error.message });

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
        pages,
    };
}

module.exports = { crawl };
