/**
 * Easebuzz Date-Range Transaction Retrieval Controller
 *
 * Fetches transaction records across a specified date range using
 * the Easebuzz modern V2 JSON retrieval endpoint.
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
 * Recursively trims all string values in a payload object or array.
 *
 * @param {*} payload - The payload value to trim.
 * @returns {*} Payload with all string values trimmed.
 */
function trimPayloadValues(payload) {
  if (typeof payload === 'string') {
    return payload.trim();
  }
  if (Array.isArray(payload)) {
    return payload.map((item) => trimPayloadValues(item));
  }
  if (payload !== null && typeof payload === 'object') {
    return Object.fromEntries(
      Object.entries(payload).map(([key, value]) => [key, trimPayloadValues(value)])
    );
  }
  return payload;
}

/**
 * @typedef {Object} EasebuzzTransactionDateItem
 * @property {string} status - Settlement status of the transaction.
 * @property {number} total_debit_amount - Gross amount debited.
 * @property {number} net_debit_amount - Net debited amount post-deductions.
 * @property {string} easepayid - Unique Easebuzz transaction identifier.
 * @property {string} firstname - Customer first name.
 * @property {string} phone - Customer phone number.
 * @property {string} email - Customer email address.
 * @property {string} txnid - Merchant transaction identifier.
 * @property {string} [udf1] - User defined field 1.
 * @property {string} [udf2] - User defined field 2.
 * @property {string} [udf3] - User defined field 3.
 * @property {string} [udf4] - User defined field 4.
 * @property {string} [udf5] - User defined field 5.
 */

/**
 * @typedef {Object} EasebuzzTransactionDateResponse
 * @property {boolean} status - Overall API response indicator.
 * @property {number} count - Total transaction count found for the date range.
 * @property {string|null} next - Pagination cursor for the next set of records.
 * @property {*} previous - Pagination cursor for previous records.
 * @property {Array<EasebuzzTransactionDateItem>} data - Array of matching transaction items.
 */

/**
 * Retrieves transaction records for a specified date range.
 *
 * @async
 * @function transactionDate
 * @description Validates credentials, verifies presence of start and end dates,
 * computes the SHA-512 authentication hash, builds the nested JSON payload,
 * and executes a POST request to the Easebuzz date-range retrieval endpoint.
 *
 * @param {Object} params - Date range query parameters.
 * @param {string} params.start_date - Start date in DD-MM-YYYY format (required; `merchant_db_start_date` also accepted).
 * @param {string} params.end_date - End date in DD-MM-YYYY format (required; `merchant_db_end_date` also accepted).
 * @param {string} [params.merchant_email] - Registered merchant email (used in hash if provided: key|merchant_email|start_date|end_date|salt).
 * @param {string} [params.submerchant_id] - Filter transactions by specific sub-merchant ID.
 * @param {string} [params.page] - Alphanumeric cursor value for paginated result retrieval.
 * @param {string} [params.additional_data] - Comma-separated extra fields (e.g. 'transaction_charges,payout_details,settlement_amount').
 * @param {string} [key] - Optional override merchant key (defaults to config/env).
 * @param {string} [salt] - Optional override merchant salt (defaults to config/env).
 *
 * @returns {Promise<{ action: 'response', data: EasebuzzTransactionDateResponse } | { action: 'error', data: { status: number, error_desc: string, data: string } }>}
 *
 * @example Success return:
 * {
 *   action: 'response',
 *   data: {
 *     status: true,
 *     count: 25,
 *     next: 'alphanumeric_next_cursor',
 *     previous: null,
 *     data: [
 *       {
 *         txnid: 'TXN_001',
 *         easepayid: 'E240510...',
 *         firstname: 'Akriti',
 *         email: 'merchant@example.com',
 *         phone: '9876543210',
 *         total_debit_amount: 500,
 *         net_debit_amount: 490,
 *         status: 'success'
 *       }
 *     ]
 *   }
 * }
 *
 * @example Error return:
 * {
 *   action: 'error',
 *   data: { status: 0, error_desc: 'start_date is required', data: 'Parameter validation failed' }
 * }
 */
export default async function transactionDate(params, key, salt) {
  // 1. Validate merchant credentials
  const creds = validateCredentials(key, salt, config);
  if (!creds.isValid) return creds.error;

  const merchantKey = creds.key;
  const merchantSalt = creds.salt;

  try {
    // 2. Sanitize and trim incoming form parameters
    const validatedpayload = validateParams(params);

    const startDate = String(validatedpayload.start_date || validatedpayload.merchant_db_start_date || '').trim();
    const endDate = String(validatedpayload.end_date || validatedpayload.merchant_db_end_date || '').trim();
    const merchantEmail = String(validatedpayload.merchant_email || '').trim();
    const submerchantId = String(validatedpayload.submerchant_id || '').trim();
    const page = String(validatedpayload.page || '').trim();
    const additionalData = String(validatedpayload.additional_data || '').trim();

    validatedpayload.start_date = startDate;
    validatedpayload.end_date = endDate;
    validatedpayload.merchant_email = merchantEmail;

    // 3. Verify mandatory fields using MANDATORY_FIELDS
    const errors = validateMandatoryFields(validatedpayload, MANDATORY_FIELDS.transaction_date);
    if (errors.length > 0) {
      return {
        action: 'error',
        data: { status: 0, error_desc: errors.join(', '), data: 'Parameter validation failed' }
      };
    }

    // 4. Resolve environment and API endpoint URL via getApiUrl
    const easebuzzEnv = config.env || 'test';
    const urlCheck = getApiUrl('transaction_date', easebuzzEnv, config.transaction_date_url);
    if (!urlCheck.isValid) {
      return urlCheck.error;
    }
    const endpoint = urlCheck.url;

    // 5. Inject key and compute SHA-512 request hash
    validatedpayload.key = merchantKey;
    const hash = generateHashValue(validatedpayload, 'transaction_date', merchantKey, merchantSalt);

    // Build Easebuzz V2 nested JSON payload
    const requestPayload = trimPayloadValues({
      key: merchantKey,
      hash,
      date_range: {
        start_date: startDate,
        end_date: endDate
      },
      ...(merchantEmail && { merchant_email: merchantEmail }),
      ...(submerchantId && { submerchant_id: submerchantId }),
      ...(page && { page }),
      ...(additionalData && { additional_data: additionalData })
    });

    // 6. Dispatch HTTP request (JSON)
    const response = await postRequest(endpoint, requestPayload, 'json');

    // 7. Format and return response envelope
    return { action: 'response', data: response };
  } catch (error) {
    // 8. Catch and wrap runtime/network exceptions
    return { action: 'error', data: 'network error' };
  }
}