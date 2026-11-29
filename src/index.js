
const { crawl } = require('./crawler');

async function scan(url, options = {}) {
    return crawl(url, options);
}

module.exports = {
    scan,
};
