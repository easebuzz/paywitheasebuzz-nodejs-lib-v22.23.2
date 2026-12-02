/**
 * Initiates an Easebuzz payment and returns either EaseCheckout (iframe) credentials
 * or a redirect URL for Hosted Checkout based on EASEBUZZ_IFRAME.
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
 * Checks whether EaseCheckout (iframe) mode is enabled (1) or Hosted Checkout (0).
 */
function isEaseCheckoutEnabled() {
  const flag = config.iframe ?? process.env.EASEBUZZ_IFRAME ?? '0';
  return String(flag).trim() === '1' || flag === true;
}

export default async function initiatePayment(params, key, salt) {
  const useIframe = isEaseCheckoutEnabled();

  const formatError = (errorObj) =>
    useIframe
      ? { action: 'json', data: errorObj }
      : { action: 'error', data: errorObj };

  // 1. Validate merchant credentials
  const creds = validateCredentials(key, salt, config);
  if (!creds.isValid) {
    return formatError(creds.error.data);
  }

  const merchantKey = creds.key;
  const merchantSalt = creds.salt;

  try {
    // 2. Sanitize and trim incoming form parameters
    const validatedPayload = validateParams(params);

    for (let additional = 1; additional <= 10; additional += 1) {
      validatedPayload[`udf${additional}`] ??= '';
    }

    // 3. Verify mandatory fields using MANDATORY_FIELDS
    const errors = validateMandatoryFields(validatedPayload, MANDATORY_FIELDS.initiate_payment);
    if (errors.length > 0) {
      return formatError({
        status: 0,
        error_desc: errors.join(', '),
        data: 'Parameter validation failed'
      });
    }

    // 4. Resolve environment and API endpoint URL via getApiUrl
    const env = config.env;
    const urlCheck = getApiUrl('initiate_payment', env, config.initiate_payment_url);
    if (!urlCheck.isValid) {
      return formatError(urlCheck.error.data);
    }
    const endpoint = urlCheck.url;

    // 5. Inject key and compute SHA-512 request hash
    validatedPayload.key = merchantKey;
    validatedPayload.hash = generateHashValue(validatedPayload, 'initiate_payment', merchantKey, merchantSalt);

    // 6. Dispatch HTTP request (form-urlencoded)
    const response = await postRequest(endpoint, validatedPayload, 'form');

    // 7. Format and return response envelope based on EASEBUZZ_IFRAME
    if (response.status === 1) {
      const accessKey = String(response.data || '').trim();
      const baseUrl = new URL(endpoint).origin;

      if (useIframe) {
        return {
          action: 'json',
          data: {
            status: 1,
            data: {
              key: merchantKey,
              access_key: accessKey,
              env: config.env
            }
          }
        };
      }

      return {
        action: 'redirect',
        url: `${baseUrl}/pay/${encodeURIComponent(accessKey)}`
      };
    }

    return formatError(
      typeof response === 'object' && response !== null
        ? response
        : { status: 0, error_desc: 'Payment initiation failed', data: 'Payment initiation failed' }
    );
  } catch (error) {
    // 8. Catch and wrap runtime/network exceptions safely
    return useIframe
      ? { action: 'json', data: { status: 0, error_desc: 'Network error', data: 'network error' } }
      : { action: 'error', data: 'network error' };
  }
}