# Website Route Scanner

A lightweight website route scanner built with **Node.js**. It crawls websites, discovers internal URLs and identifies accessible HTML routes while applying security restrictions to network requests.

## Features

- **Website crawling** — automatically discovers links across a website.
- **Same-origin restrictions** — only follows links belonging to the original website.
- **URL parsing** — extracts, normalizes and deduplicates URLs.
- **SSRF protection** — blocks local, private and restricted IP addresses.
- **DNS pinning** — connects using the IP address validated before the request.
- **Redirect protection** — rejects redirects instead of following unvalidated destinations.
- **Request timeouts** — limits how long HTTP requests can run.
- **Response size limits** — prevents excessively large responses.
- **Request cancellation** — supports AbortController signals.
- **Rate limiting** — limits API requests to 5 per minute per IP.
- **Concurrency control** — allows a maximum of 3 simultaneous scans.
- **Scan time limit** — limits individual scans to 30 seconds.

## Requirements

- Node.js 18 or newer
- npm

## Installation

Clone the repository:

```bash
git clone <YOUR_REPOSITORY_URL>
cd website-route-scaner
```

Install dependencies:

```bash
npm install
```

Alternatively, for a clean installation using the lockfile:

```bash
npm ci
```

## Running the project

Start the API server:

```bash
npm start
```

By default, the server runs at:

```text
http://127.0.0.1:3000
```

To check whether the server is running:

```bash
curl http://127.0.0.1:3000/health
```

Example response:

```json
{
  "status": "ok",
  "service": "website-route-scanner",
  "activeScans": 0,
  "maxConcurrentScans": 3,
  "maxScanTime": "30s"
}
```

## API Documentation

### POST /api/scan

Starts a website scan.

**Request headers:**

```http
Content-Type: application/json
```

**Request body:**

```json
{
  "url": "https://example.com",
  "maxPages": 10,
  "maxDepth": 2
}
```

| Parameter | Type | Default | Description |
|---|---|---:|---|
| `url` | String | Required | Website to scan |
| `maxPages` | Number | 50 | Maximum number of pages to visit |
| `maxDepth` | Number | 2 | Maximum crawling depth |

**Parameter restrictions:**

- `url` must be a string no longer than 2048 characters.
- `maxPages` must be between 1 and 500.
- `maxDepth` must be between 0 and 10.

**Example using curl:**

```bash
curl -X POST http://127.0.0.1:3000/api/scan \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "maxPages": 10,
    "maxDepth": 2
  }'
```

**Example response:**

```json
{
  "startUrl": "https://example.com/",
  "pagesVisited": 3,
  "routes": [
    "https://example.com/",
    "https://example.com/about",
    "https://example.com/contact"
  ]
}
```

### GET /health

Returns the server health status and current scan information.

```bash
curl http://127.0.0.1:3000/health
```

## HTTP Status Codes

| Status | Meaning |
|---|---|
| `200` | Scan completed successfully |
| `400` | Invalid URL or scan request failed |
| `408` | Scan exceeded its time limit |
| `429` | API rate limit exceeded |
| `503` | Maximum concurrent scans reached |

## Security

Security is an important part of this project.

The scanner implements several protections designed to reduce the risk of Server-Side Request Forgery (SSRF) and uncontrolled network requests.

### Network restrictions

- Only HTTP and HTTPS protocols are accepted.
- Localhost and local hostnames are blocked.
- Private and restricted IPv4 destinations are rejected.
- IPv6 literal destinations are not currently supported.
- Custom ports are rejected.
- URLs containing embedded credentials are rejected.
- DNS results are checked before connecting.
- HTTP connections use the previously validated IP address.
- Redirects are rejected and are not followed automatically.

### Request restrictions

- Maximum response size: 1 MB by default.
- Maximum HTTP request timeout: 10 seconds by default.
- Maximum scan duration: 30 seconds.
- Maximum simultaneous scans: 3.
- API rate limit: 5 requests per minute per IP.

**Important:** These protections reduce risk but do not constitute a guarantee against every SSRF or network attack. The IP classification rules and API security should receive further review before public production deployment.

Do not expose the API publicly without considering authentication, access control, monitoring and appropriate network isolation.

## Project Structure

```text
website-route-scaner/
│
├── src/
│   ├── index.js
│   ├── crawler.js
│   ├── fetcher.js
│   ├── http-request.js
│   ├── parser.js
│   ├── security.js
│   ├── server.js
│   └── sitemap.js
│
├── tests/
│   ├── crawler.test.js
│   ├── fetcher.test.js
│   ├── parser.test.js
│   └── security.test.js
│
├── package.json
├── package-lock.json
└── README.md
```

## Running Tests

This project uses Node.js's built-in test runner.

Run the complete test suite:

```bash
npm test
```

The tests cover:

- URL validation.
- Private and restricted IP detection.
- IPv6 address handling.
- HTML link extraction.
- Crawling depth and page limits.
- Duplicate URL prevention.
- Request cancellation.
- Redirect rejection.
- DNS pinning.

## Configuration

The server supports environment variables:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `HOST` | `127.0.0.1` | Server bind address |

Example:

```bash
PORT=8080 HOST=127.0.0.1 npm start
```

## Technologies

- [Node.js](https://nodejs.org/) — JavaScript runtime.
- [Express](https://expressjs.com/) — HTTP API framework.
- [Cheerio](https://cheerio.js.org/) — HTML parsing.
- [express-rate-limit](https://www.npmjs.com/package/express-rate-limit) — API rate limiting.
- [Node.js Test Runner](https://nodejs.org/api/test.html) — automated testing.

## Development

The scanner was developed as a project to explore:

- HTTP networking and DNS resolution.
- Website crawling and HTML parsing.
- Network security and SSRF prevention.
- API development with Express.
- Asynchronous JavaScript.
- Automated testing.

## License

Specify your chosen open-source license here, for example MIT, before publishing the project.
