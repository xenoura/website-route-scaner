
const test = require('node:test');
const assert = require('node:assert/strict');

const {
    validateTarget,
    isPrivateIP,
} = require('../src/security');

// Basic protection tests

test('Blocks localhost', async () => {
    await assert.rejects(
        validateTarget('http://localhost'),
        /Local hostnames/
    );
});

test('Blocks private IPv4', async () => {
    await assert.rejects(
        validateTarget('http://192.168.1.1'),
        /public IPv4/
    );
});

test('Blocks loopback IPv4', async () => {
    await assert.rejects(
        validateTarget('http://127.0.0.1'),
        /public IPv4/
    );
});

test('Blocks file protocol', async () => {
    await assert.rejects(
        validateTarget('file:///etc/passwd'),
        /HTTP and HTTPS/
    );
});

test('Recognizes private IPv4 addresses', () => {
    assert.equal(isPrivateIP('10.0.0.1'), true);
    assert.equal(isPrivateIP('172.16.0.1'), true);
    assert.equal(isPrivateIP('192.168.1.1'), true);
});

test('Recognizes public IPv4 addresses', () => {
    assert.equal(isPrivateIP('8.8.8.8'), false);
});

test('Blocks IPv6 loopback', () => {
    assert.equal(isPrivateIP('::1'), true);
});

// Additional protection tests

test('Blocks reserved IPv4 ranges', () => {
    assert.equal(isPrivateIP('192.0.2.1'), true);
    assert.equal(isPrivateIP('198.51.100.1'), true);
    assert.equal(isPrivateIP('203.0.113.1'), true);
    assert.equal(isPrivateIP('100.64.0.1'), true);
});

test('Blocks IPv6 unique-local addresses', () => {
    assert.equal(isPrivateIP('fc00::1'), true);
    assert.equal(isPrivateIP('fd00::1'), true);
});

test('Blocks URL credentials', async () => {
    await assert.rejects(
        validateTarget('https://user:password@example.com'),
        /credentials/
    );
});

test('Blocks unsupported protocols', async () => {
    await assert.rejects(
        validateTarget('ftp://example.com'),
        /HTTP and HTTPS/
    );
});

test('Blocks custom ports', async () => {
    await assert.rejects(
        validateTarget('http://example.com:8080'),
        /Custom ports/
    );
});

test('Blocks IPv6 link-local addresses', () => {
    assert.equal(isPrivateIP('fe80::1'), true);
});

test('Blocks IPv6 multicast addresses', () => {
    assert.equal(isPrivateIP('ff02::1'), true);
});

test('Blocks IPv6 documentation addresses', () => {
    assert.equal(isPrivateIP('2001:db8::1'), true);
});

test('Blocks IPv4-mapped private IPv6 addresses', () => {
    assert.equal(isPrivateIP('::ffff:192.168.1.1'), true);
});

test('Blocks hexadecimal IPv4-mapped private IPv6 addresses', () => {
    assert.equal(isPrivateIP('::ffff:c0a8:0101'), true);
});

test('Recognizes public IPv6 addresses', () => {
    assert.equal(isPrivateIP('2606:4700:4700::1111'), false);
});

