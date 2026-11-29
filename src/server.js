
const path = require('node:path');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { scan } = require('./index');

const app = express();

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

app.disable('x-powered-by');
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Rate limiting: 5 requests per minute per IP.
const scanLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
        error: 'Too many scan requests. Please try again later.',
    },
});

// Maximum 3 simultaneous scans.
const MAX_CONCURRENT_SCANS = 3;
let activeScans = 0;

// Maximum scan duration: 30 seconds.
const MAX_SCAN_TIME = 30 * 1000;

app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'website-route-scanner',
        activeScans,
        maxConcurrentScans: MAX_CONCURRENT_SCANS,
        maxScanTime: `${MAX_SCAN_TIME / 1000}s`,
    });
});

app.post('/api/scan', scanLimiter, async (req, res) => {
    const { url, maxPages, maxDepth } = req.body || {};

    if (typeof url !== 'string' || url.length > 2048) {
        return res.status(400).json({
            error: 'A valid URL is required',
        });
    }

    if (activeScans >= MAX_CONCURRENT_SCANS) {
        return res.status(503).json({
            error: 'Scanner is busy. Please try again later.',
        });
    }

    activeScans++;

    const controller = new AbortController();

    const timeout = setTimeout(() => {
        controller.abort(new Error('SCAN_TIMEOUT'));
    }, MAX_SCAN_TIME);

    try {
        const result = await scan(url, {
            maxPages,
            maxDepth,
            signal: controller.signal,
        });

        return res.json(result);

    } catch (error) {
        if (controller.signal.aborted) {
            return res.status(408).json({
                error: 'Scan exceeded the 30-second time limit.',
            });
        }

        return res.status(400).json({
            error: error.message,
        });

    } finally {
        clearTimeout(timeout);
        activeScans--;
    }
});

app.listen(PORT, HOST, () => {
    console.log(`Scanner running at http://${HOST}:${PORT}`);
});
