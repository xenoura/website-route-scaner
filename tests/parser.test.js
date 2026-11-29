
const test = require('node:test');
const assert = require('node:assert/strict');

const { parseLinks } = require('../src/parser');

test('Extracts absolute URLs', () => {
    const html = `
        <a href="https://example.com/about">About</a>
        <a href="https://example.com/contact">Contact</a>
    `;

    const links = parseLinks(html, 'https://example.com');

    assert.deepEqual(links, [
        'https://example.com/about',
        'https://example.com/contact',
    ]);
});

test('Resolves relative URLs', () => {
    const html = `
        <a href="/about">About</a>
        <a href="contact">Contact</a>
    `;

    const links = parseLinks(html, 'https://example.com');

    assert.deepEqual(links, [
        'https://example.com/about',
        'https://example.com/contact',
    ]);
});

test('Ignores non-HTTP protocols', () => {
    const html = `
        <a href="javascript:alert(1)">JS</a>
        <a href="mailto:test@example.com">Email</a>
        <a href="tel:123456">Phone</a>
        <a href="https://example.com/safe">Safe</a>
    `;

    const links = parseLinks(html, 'https://example.com');

    assert.deepEqual(links, [
        'https://example.com/safe',
    ]);
});

test('Removes URL fragments', () => {
    const html = `
        <a href="/about#team">Team</a>
        <a href="/about#history">History</a>
    `;

    const links = parseLinks(html, 'https://example.com');

    assert.deepEqual(links, [
        'https://example.com/about',
    ]);
});

test('Removes duplicate URLs', () => {
    const html = `
        <a href="/about">About</a>
        <a href="/about">About again</a>
    `;

    const links = parseLinks(html, 'https://example.com');

    assert.equal(links.length, 1);
});
