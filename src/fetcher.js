
const { resolveTarget } = require('./security');
const { requestPage } = require('./http-request');

const DEFAULT_TIMEOUT = 10000;
const DEFAULT_MAX_BYTES = 1024 * 1024;

async function fetchPage(input, options = {}) {
    const timeout = options.timeout ?? DEFAULT_TIMEOUT;
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
    const signal = options.signal;

    if (!Number.isInteger(timeout) || timeout < 1 || timeout > 60000) {
        throw new Error('Invalid timeout');
    }

    if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 10 * 1024 * 1024) {
        throw new Error('Invalid response size limit');
    }

    if (signal?.aborted) {
        throw signal.reason || new Error('Request aborted');
    }

    const target = await resolveTarget(input);

    if (signal?.aborted) {
        throw signal.reason || new Error('Request aborted');
    }

    return requestPage(target, {
        timeout,
        maxBytes,
        signal,
    });
}

module.exports = { fetchPage };
