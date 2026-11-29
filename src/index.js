
const { crawl } = require('./crawler');

async function scan(url, options = {}) {
    return crawl(url, { useSitemap: true, ...options });
}

module.exports = {
    scan,
};
