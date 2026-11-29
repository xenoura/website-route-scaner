
const MAX_SITEMAP_URLS = 500;

function decodeEntities(value) {
    return value
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'");
}

// Extracts every <loc> value from a sitemap XML document.
function extractLocs(xml) {
    const urls = [];
    const pattern = /<loc>\s*([^<]+?)\s*<\/loc>/gi;
    let match;

    while ((match = pattern.exec(xml)) !== null) {
        urls.push(decodeEntities(match[1]));
    }

    return urls;
}

// Downloads /sitemap.xml for the start URL. Any failure just means no
// sitemap URLs are added, so the crawl continues normally.
async function loadSitemapUrls(start, fetch, options = {}) {
    const sitemapUrl = new URL('/sitemap.xml', start).href;

    try {
        const response = await fetch(sitemapUrl, { signal: options.signal });

        if (response.statusCode !== 200) return [];

        return extractLocs(response.body.toString('utf8')).slice(0, MAX_SITEMAP_URLS);
    } catch (error) {
        if (options.signal?.aborted) throw error;
        return [];
    }
}

module.exports = { extractLocs, loadSitemapUrls };
