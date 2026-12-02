/**
 * Trims and validates merchant credentials (key and salt).
 * Checks explicit arguments first, falls back to config object properties.
 *
 * @param {string} [key]
 * @param {string} [salt]
 * @param {object} [config={}]
 * @returns {{ isValid: boolean, key?: string, salt?: string, error?: { action: string, data: { status: number, error_desc: string, data: string } } }}
 */
export function validateCredentials(key, salt, config = {}) {
  const merchantKey = (key || config.key || '').toString().trim();
  const merchantSalt = (salt || config.salt || '').toString().trim();

  if (!merchantKey || !merchantSalt) {
    return {
      isValid: false,
      error: {
        action: 'error',
        data: {
          status: 0,
          error_desc: 'Merchant key and salt are required and cannot be empty',
          data: 'Credential validation failed'
        }
      }
    };
  }

  return {
    isValid: true,
    key: merchantKey,
    salt: merchantSalt
  };
}

export function validateParams(params) {
  const sanitized = {};

  for (const [key, value] of Object.entries(params || {})) {
    if (value === '' || value === null || value === undefined) {
      continue;
    }

    const sanitizedValue = typeof value === 'string' ? value.substring(0, 500) : value;
    if (sanitizedValue !== '') {
      sanitized[key] = sanitizedValue;
    }
  }

  return sanitized;
}

export function validateMandatoryFields(payload, requiredFields) {
  const values = payload || {};
  return requiredFields
    .filter(field => !values[field] || !values[field].toString().trim())
    .map(field => `${field} is required`);
} 

export function validateInitiatePaymentParams(params) {
  const values = params || {};
  const mandatoryFields = [
    'txnid',
    'amount',
    'firstname',
    'email',
    'phone',
    'productinfo',
    'surl',
    'furl'
  ];
  const errors = validateMandatoryFields(values, mandatoryFields);

  if (values.email) {
    const email = values.email.toString().trim();
    const emailRegex = /^(([^<>()\[\]\.,;:\s@"]+(\.[^<>()\[\]\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
    if (email.length > 200 || !emailRegex.test(email)) {
      errors.push('Invalid email format');
    }
  }

  if (values.amount && (!Number.isFinite(Number(values.amount)) || Number(values.amount) < 1)) {
    errors.push('Amount must be Greater or Equal to 1');
  }

  if (values.phone) {
    const phone = values.phone.toString().trim();
    const phoneRegex = /^(\+\d{1,4}[-]?)?\d{5,20}$/;
    const digitsOnly = phone.replace(/\D/g, '');
    if (digitsOnly.length > 20 || !phoneRegex.test(phone)) {
      errors.push('Invalid phone number format');
    }
  }
  if (
    typeof values.payment_category === 'string' &&
    values.payment_category.toUpperCase() === 'TPV'
  ) {
    if (!values.account_no || !values.account_no.toString().trim()) {
      errors.push('account_no is required when payment_category is TPV');
    }
    if (!values.ifsc || !values.ifsc.toString().trim()) {
      errors.push('ifsc is required when payment_category is TPV');
    }
  }

  return errors;
}