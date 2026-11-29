
const dns = require('node:dns').promises;
const net = require('node:net');

// Hostnames that must never be scanned.
const blockedHostnames = new Set([
    'localhost',
    'metadata.google.internal',
]);

// Restricted IPv4 address ranges.
const blockedIPv4 = new net.BlockList();

for (const [range, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.88.99.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
]) {
    blockedIPv4.addSubnet(range, prefix, 'ipv4');
}

// Restricted IPv6 address ranges.
const blockedIPv6 = new net.BlockList();

for (const [range, prefix] of [
    ['::', 128],
    ['::1', 128],
    ['fc00::', 7],
    ['fe80::', 10],
    ['ff00::', 8],
    ['2001:db8::', 32],
]) {
    blockedIPv6.addSubnet(range, prefix, 'ipv6');
}

// Checks whether an IP address is private or restricted.
function isPrivateIP(ip) {
    const family = net.isIP(ip);

    if (family === 4) {
        return blockedIPv4.check(ip, 'ipv4');
    }

    if (family === 6) {
        const normalized = ip.toLowerCase();

        // Handle IPv4-mapped IPv6 addresses.
        if (normalized.startsWith('::ffff:')) {
            const mapped = normalized.slice(7);

            // Dotted IPv4 notation.
            if (net.isIP(mapped) === 4) {
                return isPrivateIP(mapped);
            }

            // Hexadecimal IPv4 notation.
            const match = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(mapped);

            if (match) {
                const high = parseInt(match[1], 16);
                const low = parseInt(match[2], 16);

                const ipv4 = [
                    high >> 8,
                    high & 255,
                    low >> 8,
                    low & 255,
                ].join('.');

                return isPrivateIP(ipv4);
            }
        }

        return blockedIPv6.check(ip, 'ipv6');
    }

    // Reject invalid or unsupported IP formats.
    return true;
}

// Validates a URL and resolves it to a safe public IPv4 address.
async function resolveTarget(input) {
    let url;

    try {
        url = new URL(input);
    } catch {
        throw new Error('Invalid URL');
    }

    // Only HTTP and HTTPS are supported.
    if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Only HTTP and HTTPS are allowed');
    }

    // Reject embedded credentials.
    if (url.username || url.password) {
        throw new Error('URL credentials are not allowed');
    }

    // Reject custom ports.
    if (url.port) {
        throw new Error('Custom ports are not allowed');
    }

    const hostname = url.hostname
        .toLowerCase()
        .replace(/^\[|\]$/g, '');

    // Block local hostnames.
    if (
        blockedHostnames.has(hostname) ||
        hostname.endsWith('.localhost') ||
        hostname.endsWith('.local') ||
        hostname.endsWith('.internal')
    ) {
        throw new Error('Local hostnames are not allowed');
    }

    const family = net.isIP(hostname);

    // Handle IPv4 literal addresses.
    if (family === 4) {
        if (isPrivateIP(hostname)) {
            throw new Error('Only public IPv4 targets are supported');
        }

        return {
            url,
            address: hostname,
            family: 4,
        };
    }

    // IPv6 literal addresses are not currently supported.
    if (family === 6) {
        throw new Error('Only public IPv4 targets are supported');
    }

    // Resolve DNS names.
    const addresses = await dns.lookup(hostname, {
        all: true,
        verbatim: true,
    });

    if (!addresses.length) {
        throw new Error('Hostname did not resolve');
    }

    // Reject the hostname if ANY returned address is restricted.
    if (addresses.some(entry => isPrivateIP(entry.address))) {
        throw new Error('DNS returned a private or restricted IP');
    }

    // Select a public IPv4 address.
    const ipv4 = addresses.find(entry =>
        entry.family === 4 && !isPrivateIP(entry.address)
    );

    if (!ipv4) {
        throw new Error('No supported public IPv4 address found');
    }

    return {
        url,
        address: ipv4.address,
        family: 4,
    };
}

// Compatibility helper for existing tests.
async function validateTarget(input) {
    const result = await resolveTarget(input);
    return result.url;
}

module.exports = {
    resolveTarget,
    validateTarget,
    isPrivateIP,
};
