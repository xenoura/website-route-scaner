
const cheerio = require('cheerio');

function parseLinks(html, baseUrl) {
    const $ = cheerio.load(html);
    const links = new Set();

    let base;

    try {
        base = new URL(baseUrl);
    } catch {
        throw new Error('Invalid base URL');
    }

    $('a[href]').each((_, element) => {
        const href = $(element).attr('href');

        if (!href) return;

        try {
            const url = new URL(href, base);

            if (!['http:', 'https:'].includes(url.protocol)) {
                return;
            }

            url.hash = '';

            links.add(url.href);
        } catch {
            // Ignore malformed links.
        }
    });

    return [...links];
}

module.exports = { parseLinks };
