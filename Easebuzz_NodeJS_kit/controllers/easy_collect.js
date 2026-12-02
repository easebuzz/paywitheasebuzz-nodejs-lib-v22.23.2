/**
 * Easebuzz EasyCollect Payment Link Controller
 *
 * Creates or updates one-time payment links via Easebuzz EasyCollect V1 API (JSON),
 * with support for multi-channel notifications (SMS, Email, WhatsApp) and partial payments.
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
 * Normalizes boolean flags from either JSON booleans or HTML form strings ('true', '1', 'on', 'false', '0').
 *
 * @param {*} value - Incoming boolean or string representation.
 * @returns {boolean|undefined} Parsed boolean, or undefined if not provided/unrecognized.
 */
function parseBooleanFlag(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
    if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  }
  return undefined;
}

/**
 * @typedef {Object} EasebuzzEasyCollectOperation
 * @property {'sms'|'email'|'whatsapp'} type - Notification channel.
 * @property {string} template - Template identifier or content description.
 */

/**
 * @typedef {Object} EasebuzzEasyCollectData
 * @property {number} id - Unique EasyCollect internal ID.
 * @property {string} name - Customer full name.
 * @property {string} email - Customer email address.
 * @property {string} phone - Customer phone number.
 * @property {string} amount - Collection amount formatted as decimal string.
 * @property {string} merchant_txn - Merchant transaction ID.
 * @property {number} payment_made - Payment count or settlement flag.
 * @property {string} state - Link status (e.g., 'active', 'inactive').
 * @property {number} sms_count - Number of SMS notifications dispatched.
 * @property {number} email_count - Number of email notifications dispatched.
 * @property {string} message - Message associated with payment link.
 * @property {string} [udf1] - User defined field 1.
 * @property {string} [udf2] - User defined field 2.
 * @property {string} [udf3] - User defined field 3.
 * @property {string} [udf4] - User defined field 4.
 * @property {string} [udf5] - User defined field 5.
 * @property {string} expiry_date - Link expiration date string.
 * @property {string} payment_url - Direct Easebuzz checkout link for the customer.
 * @property {string} created_date - Link creation timestamp.
 * @property {string} updated_date - Last update timestamp.
 */

/**
 * @typedef {Object} EasebuzzEasyCollectResponse
 * @property {boolean} status - API response indicator.
 * @property {string} message - Descriptive status message.
 * @property {EasebuzzEasyCollectData} data - Created payment link details.
 */

/**
 * Creates or updates an EasyCollect payment link.
 *
 * @async
 * @function easyCollect
 * @description Validates credentials, verifies required parameters (`name`, `phone`, `amount`),
 * formats the SHA-512 authentication hash (`key|merchant_txn|name|email|phone|amount|udf1-5|message|salt`)
 * or accepts a Bearer token, and executes an `application/json` POST request to Easebuzz.
 *
 * @param {Object} params - Payment link request parameters.
 * @param {string} params.name - Customer full name (required; `customer_name` also accepted).
 * @param {string} params.phone - 10-digit customer mobile number (required; `customer_phone` also accepted).
 * @param {string|number} params.amount - Payment amount (required).
 * @param {string} [params.email] - Customer email address (`customer_email` also accepted).
 * @param {string} [params.merchant_txn] - Custom unique transaction ID (`txnid` also accepted; auto-generated if omitted).
 * @param {string} [params.message] - Message displayed to the customer with the payment link.
 * @param {string} [params.expiry_date] - Expiration date in 'DD-MM-YYYY HH:MM:SS AM/PM' or 'DD-MM-YYYY'.
 * @param {Array<EasebuzzEasyCollectOperation>} [params.operation] - Notification dispatch config (SMS, Email, WhatsApp).
 * @param {boolean|string} [params.update] - Pass true when updating an existing link.
 * @param {boolean|string} [params.active] - Pass true to activate or false to deactivate (requires update=true).
 * @param {boolean|string} [params.accept_partial_payment] - Pass true to allow partial payments on the link.
 * @param {string} [params.sub_merchant_id] - Sub-merchant ID (for sub-aggregator merchants).
 * @param {string|Object} [params.split_percentage] - JSON string/object defining split percentages across accounts.
 * @param {string} [params.token] - Token from Easy Collect Authenticate API (bypasses hash calculation).
 * @param {string} [params.udf1=''] - Optional User Defined Field 1.
 * @param {string} [params.udf2=''] - Optional User Defined Field 2.
 * @param {string} [params.udf3=''] - Optional User Defined Field 3.
 * @param {string} [params.udf4=''] - Optional User Defined Field 4.
 * @param {string} [params.udf5=''] - Optional User Defined Field 5.
 * @param {string} [key] - Optional override merchant key (defaults to config/env).
 * @param {string} [salt] - Optional override merchant salt (defaults to config/env).
 *
 * @returns {Promise<{ action: 'response', data: EasebuzzEasyCollectResponse } | { action: 'error', data: { status: number, error_desc: string, data: string } }>}
 */
export default async function easyCollect(params, key, salt) {
  // 1. Validate merchant credentials
  const creds = validateCredentials(key, salt, config);
  if (!creds.isValid) return creds.error;

  const merchantKey = creds.key;
  const merchantSalt = creds.salt;

  try {
    // 2. Sanitize and trim incoming form parameters
    const validatedpayload = validateParams(params);

    // Map backwards-compatible aliases
    validatedpayload.name = String(validatedpayload.name || validatedpayload.customer_name || '').trim();
    validatedpayload.phone = String(validatedpayload.phone || validatedpayload.customer_phone || '').trim();
    validatedpayload.email = String(validatedpayload.email || validatedpayload.customer_email || '').trim();
    validatedpayload.merchant_txn = String(validatedpayload.merchant_txn || validatedpayload.txnid || '').trim();
    validatedpayload.message = String(validatedpayload.message || '').trim();

    // Format amount to fixed 2 decimal places
    if (validatedpayload.amount !== undefined && validatedpayload.amount !== null && validatedpayload.amount !== '') {
      const parsedAmount = parseFloat(validatedpayload.amount);
      if (!Number.isNaN(parsedAmount)) {
        validatedpayload.amount = parsedAmount.toFixed(2);
      }
    }

    // Default udf1 through udf5 to empty string if undefined
    for (let additional = 1; additional <= 5; additional += 1) {
      validatedpayload[`udf${additional}`] ??= '';
    }

    // 3. Verify mandatory fields using MANDATORY_FIELDS.easy_collect
    const errors = validateMandatoryFields(validatedpayload, MANDATORY_FIELDS.easy_collect);
    if (errors.length > 0) {
      return {
        action: 'error',
        data: { status: 0, error_desc: errors.join(', '), data: 'Parameter validation failed' }
      };
    }

    // 4. Resolve environment and API endpoint URL via getApiUrl
    const easebuzzEnv = config.env || 'prod';
    const urlCheck = getApiUrl('easy_collect', easebuzzEnv, config.easy_collect_url);
    if (!urlCheck.isValid) {
      return urlCheck.error;
    }
    const endpoint = urlCheck.url;

    // 5. Construct JSON payload and compute SHA-512 request hash
    // Sequence: key|merchant_txn|name|email|phone|amount|udf1|udf2|udf3|udf4|udf5|message|salt
    validatedpayload.key = merchantKey;

    const requestPayload = {
      key: merchantKey,
      name: validatedpayload.name,
      phone: validatedpayload.phone,
      amount: validatedpayload.amount,
      email: validatedpayload.email,
      merchant_txn: validatedpayload.merchant_txn,
      message: validatedpayload.message,
      udf1: validatedpayload.udf1,
      udf2: validatedpayload.udf2,
      udf3: validatedpayload.udf3,
      udf4: validatedpayload.udf4,
      udf5: validatedpayload.udf5
    };

    if (validatedpayload.token) {
      requestPayload.token = validatedpayload.token;
    } else {
      requestPayload.hash = generateHashValue(validatedpayload, 'easy_collect', merchantKey, merchantSalt);
    }

    if (validatedpayload.expiry_date) requestPayload.expiry_date = validatedpayload.expiry_date;

    if (Array.isArray(validatedpayload.operation)) {
      requestPayload.operation = validatedpayload.operation;
    } else {
      const operations = [];
      if (params?.op_sms) operations.push({ type: 'sms', template: 'Default sms template' });
      if (params?.op_email) operations.push({ type: 'email', template: 'Default email template' });
      if (params?.op_whatsapp) operations.push({ type: 'whatsapp', template: 'Default whatsapp template' });
      if (operations.length > 0) requestPayload.operation = operations;
    }

    const updateFlag = parseBooleanFlag(params?.update ?? validatedpayload.update);
    if (updateFlag !== undefined) requestPayload.update = updateFlag;

    const activeFlag = parseBooleanFlag(params?.active ?? validatedpayload.active);
    if (activeFlag !== undefined) requestPayload.active = activeFlag;

    const acceptPartialPaymentFlag = parseBooleanFlag(
  params?.accept_partial_payment ?? validatedpayload.accept_partial_payment
);
if (acceptPartialPaymentFlag === true) {
  requestPayload.accept_partial_payment = 'true';
}

    const subMerchantId = String(params?.sub_merchant_id ?? validatedpayload.sub_merchant_id ?? '').trim();
    if (subMerchantId) {
      requestPayload.sub_merchant_id = subMerchantId;
    }

    const splitPercentage = params?.split_percentage ?? validatedpayload.split_percentage;
    if (splitPercentage) {
      requestPayload.split_percentage =
        typeof splitPercentage === 'string' ? splitPercentage.trim() : JSON.stringify(splitPercentage);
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