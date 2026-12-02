# Easebuzz Node.js Integration Kit

A modular Easebuzz integration kit and SDK for Node.js 22 LTS. The `easebuzz-lib/` modules provide request, validation, and hash helpers; the included Express application demonstrates hosted redirect checkout, EaseCheckout (iframe checkout), and merchant dashboard APIs.

The SDK core uses Node.js built-ins only. The demo server additionally uses Express, Helmet, and express-rate-limit for HTTP routing and security middleware.

## What's New

- The SDK core has no third-party runtime dependencies. The former direct use of axios, dotenv, and js-sha512 has been replaced with Node's native `fetch()`, `--env-file`, and `node:crypto`. The Express demo still has its own runtime dependencies listed in `package.json`.
- Pure ES modules use `import`/`export` and explicit `.js` import extensions.
- Reverse callback hashes are compared with `crypto.timingSafeEqual` after validating and decoding the supplied hash.
- The iFrame form submits with browser-native `fetch()` and `FormData`/`URLSearchParams`; it does not use jQuery or `$.ajax()`.
- HTML form patterns use escaped metacharacters where needed for HTML5 validation.
- Hosted redirect and EaseCheckout v2 popup forms are both included.
- Unit tests use Node's built-in `node:test` and `node:assert/strict` modules.

> **Checkout toggle (EASEBUZZ_IFRAME):** ``controllers/initiate_payment.js` reads `EASEBUZZ_IFRAME` from `.env` (`0` for Hosted Redirect Checkout, `1` for EaseCheckout v2 popup). Both `api_name=initiate_payment` and `api_name=initiate_payment_iframe` route through the unified `controllers/initiate_payment.js` controller.

## Prerequisites and Quick Start

- Node.js >= 22.0.0 (Node.js 22 LTS recommended)
- npm
- Easebuzz merchant credentials from your [Easebuzz dashboard](https://dashboard.easebuzz.in/)

From the repository root:

```sh
cd Easebuzz_NodeJS_kit
npm install
```

Create an `.env` file in `Easebuzz_NodeJS_kit/`:

```env
EASEBUZZ_KEY=your_merchant_key
EASEBUZZ_SALT=your_merchant_salt
EASEBUZZ_ENV=test
EASEBUZZ_IFRAME=0
PORT=3000
```

Run the app using Node's native environment-file option and watcher, or the npm script:

```sh
node --env-file=.env --watch index.js
# or
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). For a non-watch start, run `node --env-file=.env index.js` or `npm start`.

| Variable | Purpose | Values/default |
|---|---|---|
| `EASEBUZZ_KEY` | Merchant key | Required; from Easebuzz |
| `EASEBUZZ_SALT` | Merchant salt used for request and callback hashes | Required; keep secret |
| `EASEBUZZ_ENV` | Selects Easebuzz API environment | `test` (default) or `prod` |
| `EASEBUZZ_IFRAME` | Intended checkout mode setting | `0` hosted redirect, `1` EaseCheckout v2 popup; |
| `PORT` | Local HTTP port | `3000` |

## Architecture

```text
paywitheasebuzz-nodejs-lib-master/
├── README.md
└── Easebuzz_NodeJS_kit/
    ├── controllers/
    │   ├── easy_collect.js
    │   ├── initiate_payment.js
    │   ├── payout.js
    │   ├── refund.js
    │   ├── refund_status.js
    │   ├── transaction.js
    │   └── transaction_date.js
    ├── easebuzz-lib/
    │   ├── client.js
    │   ├── config.js
    │   ├── hash.js
    │   ├── index.js
    │   ├── schema.js
    │   └── validator.js
    ├── public/
    │   ├── api-response.html
    │   ├── index.html
    │   ├── response.html
    │   ├── css/style.css
    │   ├── images/
    │   └── js/form-validation.js
    ├── test/
    │   └── kit.test.js
    ├── views/
    │   ├── easy_collect.html
    │   ├── initiate_payment.html
    │   ├── initiate_payment_iframe.html
    │   ├── payout.html
    │   ├── refund.html
    │   ├── refund_status.html
    │   ├── transaction.html
    │   └── transaction_date.html
    ├── index.js
    ├── package.json
    ├── package-lock.json
    └── response.js
```

The controllers are ESM handlers dispatched by `POST /easebuzz?api_name=<name>`. The SDK modules hold API host/path configuration, hash field sequences, input validation, and native `fetch()` clients. `.env` is a local file and is not shown in the tree; do not commit merchant secrets.

## Easebuzz APIs

| API | Easebuzz API path | Kit support |
|---|---|---|
| Initiate Payment | `POST /payment/initiateLink` |`api_name=initiate_payment`| Unified controller (controllers/initiate_payment.js); switches between Hosted Checkout (EASEBUZZ_IFRAME=0) and EaseCheckout v2 (EASEBUZZ_IFRAME=1) for both api_name=initiate_payment and api_name=initiate_payment_iframe
| Seamless | `/initiate_seamless_payment/` | Not implemented in this kit: no seamless controller or form is included |
| Transaction V2.1 | `POST /transaction/v2.1/retrieve` | `api_name=transaction` |
| Transaction Date V2 | `POST /transaction/v2/retrieve/date` | `api_name=transaction_date` |
| Refund V2 | `POST /transaction/v2/refund` | `api_name=refund` |
| Refund Status V1 | `POST /refund/v1/retrieve` | `api_name=refund_status` |
| Settlement V1 | `POST /settlements/v1/retrieve` | `api_name=payout` |
| Easy Collect V1 | `POST /easycollect/v1/create` | `api_name=easy_collect` |

The configured Easebuzz base host is selected by `EASEBUZZ_ENV`: test uses `testpay.easebuzz.in` and `testdashboard.easebuzz.in`; production uses `pay.easebuzz.in` and `dashboard.easebuzz.in`.

## Checkout Flows

### Hosted Checkout

1. The customer submits the hosted payment form, which posts to `/easebuzz?api_name=initiate_payment`.
2. The controller validates the fields, generates the initiation hash, and requests an access key from `/payment/initiateLink`.
3. The Express route validates the returned payment URL and redirects the browser to Easebuzz hosted checkout.
4. Easebuzz posts the result to the configured `surl` or `furl`. For local development, both can be `http://localhost:3000/response`.
5. `/response` verifies the reverse hash and sends the browser to the response page.

### EaseCheckout v2 Popup

1. The customer submits the iFrame form. Browser-native `fetch()` posts form data to `/easebuzz?api_name=initiate_payment_iframe`.
2. The controller validates the fields, creates the request hash, and returns the access key, merchant key, and environment.
3. The page opens the Easebuzz Checkout v2 popup with the access key.
4. The SDK's `onResponse` callback displays the payment result in the page.

The iFrame page loads the official Easebuzz Checkout SDK from Easebuzz. This external browser SDK is separate from the Node SDK's zero-dependency core.

### Seamless Checkout

Seamless is an Easebuzz API flow, but it is not part of the current sample application. This repository has no seamless form, controller, or route; implement that flow separately using the official [Seamless integration documentation](https://docs.easebuzz.in/docs/payment-gateway/k3ho860cy66zh-seamless-integration-merchant-hosted).

## Callback Hash Verification

The included `POST /response` handler verifies the callback using `verifyResponseHash`. A minimal Express integration looks like this:

```js
import express from 'express';
import { verifyResponseHash } from './easebuzz-lib/index.js';

const app = express();
app.use(express.urlencoded({ extended: true }));

app.post('/response', (req, res) => {
  const salt = process.env.EASEBUZZ_SALT;
  if (!salt || !verifyResponseHash(req.body.hash, req.body, salt)) {
    return res.status(400).send('Invalid payment response hash');
  }

  return res.send(req.body.status === 'success' ? 'Payment successful' : 'Payment failed');
});
```

Only treat the callback as authentic after hash verification. Validate the payment status and reconcile the transaction with your server-side order before fulfilling it.

## Tests and Sandbox

Run the native Node.js test suite from `Easebuzz_NodeJS_kit/`:

```sh
node --test
node --test --watch
```

The tests cover hash generation and verification, input sanitization, and required-field validation.

Use your Easebuzz **test** merchant key and salt for sandbox requests. Common sandbox test inputs:

| Method | Test value |
|---|---|
| Card | Visa test number `4111111111111111`, test cardholder `Test User`, CVV `123`, and a future expiry accepted by the sandbox |
| UPI success | `success@easebuzz` |
| UPI failure | `failure@easebuzz` |

Test payment methods and any OTP or authorization prompts can vary by Easebuzz sandbox configuration; use the current values shown in your merchant dashboard if these do not work.

## References

- [Easebuzz API documentation](https://docs.easebuzz.in/)
- [Initiate Payment API](https://docs.easebuzz.in/docs/payment-gateway/8ec545c331e6f-initiate-payment-api)
- [Seamless integration](https://docs.easebuzz.in/docs/payment-gateway/k3ho860cy66zh-seamless-integration-merchant-hosted)
- [Refund API V2](https://docs.easebuzz.in/docs/payment-gateway/c2ac48618b3bd-refund-api-v2)
- [Settlement API](https://docs.easebuzz.in/docs/payment-gateway/k0ynpfmhx3x0y-settlement-api)
- [Easy Collect API](https://docs.easebuzz.in/docs/payment-gateway/xnp0bvcy0ywmn-easy-collect)
