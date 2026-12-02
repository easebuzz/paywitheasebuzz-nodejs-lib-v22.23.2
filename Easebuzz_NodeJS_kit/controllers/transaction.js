/**
 * Retrieves a transaction's details from the Easebuzz API.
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
 * @async
 * @function transaction
 * @description Validates and submits a transaction detail retrieval request.
 *
 * @param {Object} params Transaction lookup details.
 * @param {string} params.txnid The merchant transaction ID passed during payment initiation (required).
 * @param {string} [key] Merchant key; falls back to configured credentials when omitted.
 * @param {string} [salt] Merchant salt; falls back to configured credentials when omitted.
 *
 * @returns {Promise<Object>} Resolves to `{ action: 'response', data }` on success,
 * or `{ action: 'error', data }` for credential, validation, URL, or runtime errors.
 *
 * @property {boolean} data.status Response status indicator.
 * @property {Array<Object>} data.msg List of matched transaction records.
 * @property {string} data.msg[].txnid The transaction ID passed during initiation.
 * @property {string} data.msg[].firstname Customer first name.
 * @property {string} data.msg[].email Customer email address.
 * @property {string} data.msg[].phone Customer phone number.
 * @property {string} data.msg[].key Merchant key used to initiate the transaction.
 * @property {string} data.msg[].mode Payment mode used (e.g., UPI, CC, DC, NB).
 * @property {string} data.msg[].unmappedstatus Unmapped status indicator (typically 'NA').
 * @property {string} data.msg[].cardCategory Card category indicator (e.g., UPI credit card or 'NA').
 * @property {string} data.msg[].addedon Transaction initiation timestamp in UTC format.
 * @property {string} data.msg[].payment_source Source gateway identifier (defaults to 'Easebuzz').
 * @property {string} data.msg[].PG_TYPE Payment gateway type flag.
 * @property {string} data.msg[].bank_ref_num Reference number issued by the processing bank.
 * @property {string} data.msg[].bankcode Bank routing/identifier code for NetBanking transactions.
 * @property {string} data.msg[].error Error description or summary of transaction outcome.
 * @property {string} data.msg[].error_Message Verbose message explaining success or failure reason.
 * @property {string} data.msg[].name_on_card Cardholder name entered during checkout ('NA' for non-card modes).
 * @property {string} data.msg[].upi_va UPI Virtual Payment Address (VPA) used for UPI transactions.
 * @property {string} data.msg[].cardnum Masked card identifier (last 4 digits; 'NA' for non-card modes).
 * @property {string} data.msg[].issuing_bank Bank that issued the card ('NA' if non-card or unavailable).
 * @property {string} data.msg[].easepayid Unique transaction identifier assigned by Easebuzz.
 * @property {string} data.msg[].amount Gross transaction amount received in request.
 * @property {string} data.msg[].net_amount_debit Net amount debited from customer account after TDR charges.
 * @property {string} data.msg[].cash_back_percentage Cashback percentage applied to transaction.
 * @property {string} data.msg[].deduction_percentage Merchant fee/TDR deduction percentage applied.
 * @property {string} data.msg[].merchant_logo Merchant brand asset URL ('NA' if not configured).
 * @property {string} data.msg[].surl Success redirect callback URL provided during initiation.
 * @property {string} data.msg[].furl Failure redirect callback URL provided during initiation.
 * @property {string} data.msg[].productinfo Product information string passed during initiation.
 * @property {string} [data.msg[].udf1] Value of User Defined Field 1.
 * @property {string} [data.msg[].udf2] Value of User Defined Field 2.
 * @property {string} [data.msg[].udf3] Value of User Defined Field 3.
 * @property {string} [data.msg[].udf4] Value of User Defined Field 4.
 * @property {string} [data.msg[].udf5] Value of User Defined Field 5.
 * @property {string} [data.msg[].udf6] Value of User Defined Field 6.
 * @property {string} [data.msg[].udf7] Value of User Defined Field 7.
 * @property {string} [data.msg[].udf8] User Defined Field 8 (typically 'NA').
 * @property {string} [data.msg[].udf9] User Defined Field 9 (typically 'NA').
 * @property {string} [data.msg[].udf10] User Defined Field 10 (typically 'NA').
 * @property {string} data.msg[].card_type Transaction instrument mode (UPI, Credit Card, Debit Card, NetBanking, Wallet).
 * @property {string} data.msg[].hash Reverse SHA-512 verification hash returned by Easebuzz.
 * @property {string} data.msg[].status Final settlement status (e.g., 'success', 'failure', 'dropped', 'pending', 'userCancelled', 'bounced').
 * @property {string} data.msg[].bank_name Bank name associated with NetBanking transactions ('NA' for other modes).
 * @property {string} data.msg[].auth_code Authorization approval code from bank ('NA' for non-card modes).
 * @property {string} data.msg[].auth_ref_num Processor or bank authorization reference number ('NA' for non-card modes).
 * @property {string} [data.msg[].response_code] Standardized gateway response code.
 * @property {string} [data.msg[].error_code] Machine-readable error identifier code.
 *
 * @example Success return:
 * {
 *   action: 'response',
 *   data: {
 *     status: true,
 *     msg: [
 *       {
 *         txnid: 'TXN123456789',
 *         firstname: 'Akriti',
 *         email: 'user@example.com',
 *         phone: '9876543210',
 *         amount: '100.00',
 *         net_amount_debit: '100.00',
 *         status: 'success',
 *         easepayid: 'E1234567890',
 *         mode: 'UPI',
 *         upi_va: 'user@okhdfcbank',
 *         hash: 'c3b...'
 *       }
 *     ]
 *   }
 * }
 *
 * @example Error return:
 * { action: 'error', data: 'txnid is required' }
 */
export default async function transaction(params, key, salt) {
  // 1. Validate merchant credentials
  const creds = validateCredentials(key, salt, config);
  if (!creds.isValid) return creds.error;

  const merchantKey = creds.key;
  const merchantSalt = creds.salt;

  try {
    // 2. Sanitize and trim incoming form parameters
    const validatedpayload = validateParams(params);

    // 3. Verify mandatory fields using MANDATORY_FIELDS
    const errors = validateMandatoryFields(validatedpayload, MANDATORY_FIELDS.transaction);
    if (errors.length > 0) {
      return {
        action: 'error',
        data: { status: 0, error_desc: errors.join(', '), data: 'Parameter validation failed' }
      };
    }

    // 4. Resolve environment and API endpoint URL via getApiUrl
    const env = config.env;
    const urlCheck = getApiUrl('transaction', env, config.transaction_url);
    if (!urlCheck.isValid) {
      return urlCheck.error;
    }
    const endpoint = urlCheck.url;

    // 5. Inject key and compute SHA-512 request hash
    validatedpayload.key = merchantKey;
    validatedpayload.hash = generateHashValue(validatedpayload, 'transaction', merchantKey, merchantSalt);

    // 6. Dispatch HTTP request (form-urlencoded)
    const response = await postRequest(endpoint, validatedpayload, 'form');
    // 7. Format and return response envelope
    return { action: 'response', data: response };
    // 8. Catch and wrap runtime/network exceptions
  } catch (error) {
    return { action: 'error', data: 'network error' };
  }
}