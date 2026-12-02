/**
 * Easebuzz Payment Gateway - Node.js Integration Kit
 *
 * Install: npm install
 * Run:     node index.js
 * URL:     http://localhost:3000
 */

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './easebuzz-lib/index.js';
import { handleResponse, getResponseData, storeAndRedirect } from './response.js';
import easyCollectController from './controllers/easy_collect.js';
import initiatePaymentController from './controllers/initiate_payment.js';
import payoutController from './controllers/payout.js';
import refundStatusController from './controllers/refund_status.js';
import refundController from './controllers/refund.js';
import transactionDateController from './controllers/transaction_date.js';
import transactionController from './controllers/transaction.js';

const app = express();
const PORT = process.env.PORT || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ─── Security Middleware ───

// Helmet sets secure HTTP headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://ebz-static.s3.ap-south-1.amazonaws.com"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", 'https://pay.easebuzz.in', 'https://testpay.easebuzz.in'],
      frameSrc: ["'self'", 'https://pay.easebuzz.in', 'https://testpay.easebuzz.in'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'", 'https://pay.easebuzz.in', 'https://testpay.easebuzz.in']
    }
  },
  crossOriginEmbedderPolicy: false
}));

// Rate limiting — prevent brute force and DoS attacks
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests from this IP, please try again after 15 minutes'
});

// ─── Middleware ───
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));

// ─── Static Files ───
app.use('/public', express.static(path.join(__dirname, 'public')));
app.use('/views', express.static(path.join(__dirname, 'views')));

// ─── Routes ───

// Home page
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/config', (_req, res) => {
  res.json({
    enable_iframe: Number(config.enable_iframe || process.env.EASEBUZZ_IFRAME || 0) === 1 ? 1 : 0
  });
});

const apiHandlers = {
  initiate_payment: initiatePaymentController,
  initiate_payment_iframe: initiatePaymentController,
  transaction: transactionController,
  transaction_date: transactionDateController,
  refund: refundController,
  refund_status: refundStatusController,
  payout: payoutController,
  easy_collect: easyCollectController
};

// API Router — all API calls go through POST /easebuzz?api_name=xxx
app.post('/easebuzz', apiLimiter, async (req, res) => {
  const apiName = req.query.api_name || req.body.api_name;
  const { key, salt, env } = config;

  if (!key || !salt) {
    return storeAndRedirect(res, { 
      status: 0, 
      message: 'Merchant key or salt not configured. Please check your .env file.' 
    });
  }

  if (!apiHandlers[apiName]) {
    return storeAndRedirect(res, { status: 0, message: 'Unknown API' });
  }

  try {
    const handler = apiHandlers[apiName];
    const result = await handler(req.body, key, salt, env);

    // Handle result based on action type
    if (result.action === 'redirect') {
      if (!result.url) {
        return storeAndRedirect(res, { status: 0, message: 'Failed to get access key from Easebuzz API' });
      }

      const ALLOWED_PAYMENT_ORIGINS = new Set([
        'https://pay.easebuzz.in',
        'https://testpay.easebuzz.in'
      ]);

      const parsedUrl = new URL(result.url);
      const apiUrlResult = config.getApiUrl('initiate_payment');
      const paymentEndpoint = typeof apiUrlResult === 'object' && apiUrlResult.url ? apiUrlResult.url : apiUrlResult;
      const expectedOrigin = new URL(paymentEndpoint).origin;

      // Extract access_key from /pay/<access_key> and validate strictly
      const pathMatch = parsedUrl.pathname.match(/^\/pay\/([a-zA-Z0-9_-]+)$/);

      if (
        !ALLOWED_PAYMENT_ORIGINS.has(expectedOrigin) ||
        parsedUrl.origin !== expectedOrigin ||
        !pathMatch
      ) {
        return storeAndRedirect(res, { status: 0, message: 'Invalid payment redirect URL' });
      }

      // Reconstruct URL from hardcoded constant + validated token to eliminate taint
      const safeBaseUrl =
        expectedOrigin === 'https://pay.easebuzz.in'
          ? 'https://pay.easebuzz.in'
          : 'https://testpay.easebuzz.in';
      const safeAccessKey = encodeURIComponent(pathMatch[1]);

      return res.redirect(`${safeBaseUrl}/pay/${safeAccessKey}`);
    }

    if (result.action === 'json') {
      return res.json(result.data);
    }

    if (result.action === 'response') {
      return storeAndRedirect(res, result.data);
    }

    if (result.action === 'error') {
      const errorPayload =
        typeof result.data === 'object' && result.data !== null
          ? result.data
          : {
              status: 0,
              error_desc: String(result.data || 'An error occurred').substring(0, 500),
              data: 'Request failed'
            };

      return storeAndRedirect(res, errorPayload);
    }

    return storeAndRedirect(res, { status: 0, message: 'Unknown response type' });
  } catch (error) {
    console.error('API Error:', error);
    return storeAndRedirect(res, { status: 0, message: 'An error occurred while processing the request' });
  }
});

// Payment response callback (surl/furl)
app.post('/response', apiLimiter, (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  handleResponse(req, res);
});

// Response data endpoint 
app.get('/response-data', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  getResponseData(req, res);
});

// ─── Start Server ───
const HOST = process.env.HOST || '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`Easebuzz Node.js Kit running at http://${HOST}:${PORT}`);
});