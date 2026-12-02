/**
 * Easebuzz Payout API V2 Controller
 *
 * Retrieves settlement and payout records (including bank UTR numbers,
 * transaction breakdowns, and processed refunds) across a specified date range.
 */

import {
  validateParams,
  validateMandatoryFields,
  MANDATORY_FIELDS,
  generateHashValue,
  postRequest,
  config
} from '../easebuzz-lib/index.js';
import { getApiUrl } from '../easebuzz-lib/config.js';
import { validateCredentials } from '../easebuzz-lib/validator.js';

/**
 * Retrieves payout and settlement records for a specified date range.
 *
 * @async
 * @function payout
 * @description Validates credentials, verifies presence of `start_date` and `end_date`,
 * computes SHA-512 authentication hash (`merchant_key|start_date|end_date|salt`) or accepts
 * an existing Bearer token, builds the nested JSON payload, and executes an `application/json`
 * POST request to the Easebuzz settlements retrieval endpoint.
 *
 * @param {Object} params - Payout retrieval query parameters.
 * @param {string} params.start_date - Start date in DD-MM-YYYY format (required).
 * @param {string} params.end_date - End date in DD-MM-YYYY format (required; must be >= start_date).
 * @param {string} [params.merchant_email] - Optional registered merchant email address.
 * @param {string} [params.submerchant_id] - Filter payouts for a specific sub-merchant (Aggregator Model).
 * @param {string} [params.sub_merchant_id] - Alias for submerchant_id from HTML form.
 * @param {string} [params.token] - Optional auth token from TOKEN Authentication API (bypasses hash requirement).
 * @param {number} [params.page_size] - Number of records per page (max 500, default 20).
 * @param {string} [params.page] - Base64 cursor value for paginated retrieval.
 * @param {string} [params.next] - Alias for next page cursor value.
 * @param {string} [params.previous] - Alias for previous page cursor value.
 * @param {string} [key] - Optional override merchant key (defaults to config/env).
 * @param {string} [salt] - Optional override merchant salt (defaults to config/env).
 *
 * @returns {Promise<{ action: 'response', data: EasebuzzPayoutResponse } | { action: 'error', data: { status: number, error_desc: string, data: string } }>}
 *
 * @example Success return:
 * {
 *   action: 'response',
 *   data: {
 *     status: true,
 *     count: 1,
 *     next: null,
 *     previous: null,
 *     data: [
 *       {
 *         paid_out: true,
 *         payout_actual_date: "Nov-27-2024 10:33:29 AM",
 *         payout_amount: 7399.57,
 *         payout_id: "P12345678",
 *         bank_name: "Mahindra Bank",
 *         bank_transaction_id: "YESB40000000000000019",
 *         peb_transactions: [ ... ]
 *       }
 *     ]
 *   }
 * }
 *
 * @example Error return:
 * {
 *   action: 'error',
 *   data: {
 *     status: 0,
 *     error_desc: 'start_date is required, end_date is required',
 *     data: 'Parameter validation failed'
 *   }
 * }
 */
export default async function payout(params, key, salt) {
  // 1. Validate merchant credentials
  const creds = validateCredentials(key, salt, config);
  if (!creds.isValid) return creds.error;

  const merchantKey = creds.key;
  const merchantSalt = creds.salt;

  try {
    // 2. Sanitize and trim incoming form parameters
    const validatedpayload = validateParams(params);

    // Support nested payout_date object or flat start_date / end_date
    const startDate = String(
      validatedpayload.start_date ||
      (validatedpayload.payout_date && validatedpayload.payout_date.start_date) ||
      ''
    ).trim();

    const endDate = String(
      validatedpayload.end_date ||
      (validatedpayload.payout_date && validatedpayload.payout_date.end_date) ||
      ''
    ).trim();

    // Normalize optional merchant_email safely
    const merchantEmail = validatedpayload.merchant_email
      ? String(validatedpayload.merchant_email).trim()
      : '';

    validatedpayload.start_date = startDate;
    validatedpayload.end_date = endDate;
    if (merchantEmail) {
      validatedpayload.merchant_email = merchantEmail;
    } else {
      delete validatedpayload.merchant_email;
    }

    // 3. Verify mandatory fields using MANDATORY_FIELDS.payout
    const errors = validateMandatoryFields(validatedpayload, MANDATORY_FIELDS.payout);
    if (errors.length > 0) {
      return {
        action: 'error',
        data: { status: 0, error_desc: errors.join(', '), data: 'Parameter validation failed' }
      };
    }

    // 4. Resolve environment and API endpoint URL via getApiUrl
    const easebuzzEnv = config.env || 'prod';
    const urlCheck = getApiUrl('payout', easebuzzEnv, config.payout_url);
    if (!urlCheck.isValid) {
      return urlCheck.error;
    }
    const endpoint = urlCheck.url;

    // 5. Construct payload; compute SHA-512 hash unless token is provided
    // Hash sequence: merchant_key|start_date|end_date|salt
    validatedpayload.merchant_key = merchantKey;

    const requestPayload = {
      merchant_key: merchantKey,
      payout_date: {
        start_date: startDate,
        end_date: endDate
      }
    };

    if (params.token) {
      requestPayload.token = String(params.token).trim();
    } else {
      requestPayload.hash = generateHashValue(validatedpayload, 'payout', merchantKey, merchantSalt);
    }

    if (merchantEmail) requestPayload.merchant_email = merchantEmail;

    const submerchantId = validatedpayload.submerchant_id || validatedpayload.sub_merchant_id;
    if (submerchantId) requestPayload.submerchant_id = submerchantId;

    if (validatedpayload.page_size) requestPayload.page_size = Number(validatedpayload.page_size);

    // Read cursor directly from raw params to avoid length truncation on Base64 tokens
    const pageCursor = String(
      params.page || params.next || params.previous || ''
    ).trim();
    if (pageCursor) requestPayload.page = pageCursor;

    // 6. Dispatch HTTP request (JSON)
    const response = await postRequest(endpoint, requestPayload, 'json');

    /**
     * @typedef {Object} EasebuzzPayoutResponse
     * @property {boolean} status - Response indicator.
     * @property {number} count - Total payout records retrieved.
     * @property {string|null} next - Link/token for the next paginated page.
     * @property {string|null} previous - Link/token for the previous page.
     * @property {Array<EasebuzzPayoutRecord>} data - Array of payout settlement records.
     */

    // 7. Format and return response envelope
    return { action: 'response', data: response };
  } catch (error) {
    // 8. Catch and wrap runtime/network exceptions
    return { action: 'error', data: 'network error' };
  }
}