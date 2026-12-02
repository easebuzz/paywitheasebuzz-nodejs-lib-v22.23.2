/**
 * Easebuzz Refund Controller
 *
 * Initiates a full or partial refund request against a transaction
 * via Easebuzz Refund API (JSON).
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
 * @typedef {Object} EasebuzzRefundResponse
 * @property {boolean} status - Response status flag indicating success or failure.
 * @property {string} message - Descriptive message detailing the refund result.
 * @property {string} easebuzz_id - Unique Easebuzz ID assigned during payment initiation.
 * @property {string} refund_id - Unique identifier generated for this refund.
 * @property {number} refund_amount - Refunded amount.
 * @property {string} merchant_refund_id - Unique merchant reference ID passed in the request.
 */

/**
 * Initiates a refund for a previously settled or initiated transaction.
 *
 * @async
 * @function refund
 * @description Validates merchant credentials, enforces required fields
 * (merchant_refund_id, easebuzz_id, refund_amount), generates the SHA-512 refund hash,
 * formats float refund amount, and executes an application/json POST request to Easebuzz.
 *
 * @param {Object} params - Refund request payload.
 * @param {string} params.merchant_refund_id - Unique merchant refund ID .
 * @param {string} params.easebuzz_id - Easebuzz transaction ID .
 * @param {string|number} params.refund_amount - Amount to refund, cast to float format.
 * @param {string} [params.udf1] - Optional User Defined Field 1.
 * @param {string} [params.udf2] - Optional User Defined Field 2.
 * @param {string} [params.udf3] - Optional User Defined Field 3.
 * @param {string} [params.udf4] - Optional User Defined Field 4.
 * @param {string} [params.udf5] - Optional User Defined Field 5.
 * @param {string} [params.udf6] - Optional User Defined Field 6.
 * @param {string} [params.udf7] - Optional User Defined Field 7.
 * @param {Object.<string, number>} [params.split_labels] - Split refund distribution map when split payments are enabled.
 * @param {string} [key] - Optional override merchant key (defaults to config/env).
 * @param {string} [salt] - Optional override merchant salt (defaults to config/env).
 *
 * @returns {Promise<{ action: 'response', data: EasebuzzRefundResponse } | { action: 'error', data: { status: number, error_desc: string, data: string } }>}
 *
 * @example Success return:
 * {
 *   action: 'response',
 *   data: {
 *     status: true,
 *     message: 'Refund Initiated',
 *     easebuzz_id: 'E240510...',
 *     refund_id: 'RF12345678',
 *     refund_amount: 100,
 *     merchant_refund_id: 'MRF_001'
 *   }
 * }
 *
 * @example Error return:
 * {
 *   action: 'error',
 *   data: { status: 0, error_desc: 'merchant_refund_id is required, easebuzz_id is required', data: 'Parameter validation failed' }
 * }
 */
export default async function refund(params, key, salt) {
  // 1. Validate merchant credentials
  const creds = validateCredentials(key, salt, config);
  if (!creds.isValid) return creds.error;

  const merchantKey = creds.key;
  const merchantSalt = creds.salt;

  try {
    // 2. Sanitize and trim incoming parameters
    const validatedpayload = validateParams(params);

    // Format refund_amount to float string (e.g. "10.00")
    if (validatedpayload.refund_amount !== undefined && validatedpayload.refund_amount !== null) {
      const parsedAmount = parseFloat(validatedpayload.refund_amount);
      if (!Number.isNaN(parsedAmount)) {
        validatedpayload.refund_amount = parsedAmount.toFixed(2);
      }
    }

    // 3. Verify mandatory fields using MANDATORY_FIELDS
    const errors = validateMandatoryFields(validatedpayload, MANDATORY_FIELDS.refund);
    if (errors.length > 0) {
      return {
        action: 'error',
        data: { status: 0, error_desc: errors.join(', '), data: 'Parameter validation failed' }
      };
    }

    // 4. Resolve environment and API endpoint URL via getApiUrl
    const easebuzzEnv = config.env || 'test';
    const urlCheck = getApiUrl('refund', easebuzzEnv, config.refund_url);
    if (!urlCheck.isValid) {
      return urlCheck.error;
    }
    const endpoint = urlCheck.url;

    // 5. Inject key and compute SHA-512 request hash
    // Hash sequence: key|merchant_refund_id|easebuzz_id|refund_amount|salt
    validatedpayload.key = merchantKey;
    const formattedAmount = Number(validatedpayload.refund_amount).toFixed(2); // "100.00"
    validatedpayload.refund_amount = formattedAmount;
    const hash = generateHashValue(validatedpayload, 'refund', merchantKey, merchantSalt);

    // Build JSON request body matching Easebuzz V2 refund contract
    const requestPayload = {
      key: merchantKey,
      merchant_refund_id: params.merchant_refund_id,
      easebuzz_id: params.easebuzz_id,
      refund_amount: formattedAmount,
      hash
    };

    // Include optional UDF parameters if provided
    for (let i = 1; i <= 7; i += 1) {
      if (params[`udf${i}`]) {
        requestPayload[`udf${i}`] = params[`udf${i}`];
      }
    }

    // Include optional split_labels object if present
    if (params.split_labels && typeof params.split_labels === 'object') {
      requestPayload.split_labels = params.split_labels;
    }

    // 6. Dispatch HTTP request (JSON)
    const response = await postRequest(endpoint, requestPayload, 'json');

    // 7. Format and return response envelope
    return { action: 'response', data: response };
  } catch (error) {
    // 8. Catch and wrap runtime/network exceptions
    return { action: 'error', data: 'network error' };
  }
}