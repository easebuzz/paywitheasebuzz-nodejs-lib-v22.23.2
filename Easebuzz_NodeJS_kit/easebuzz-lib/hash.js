import crypto from 'node:crypto';
import { HASH_SEQUENCES, REVERSE_HASH_SEQUENCE } from './schema.js';

/**
 * @param {string} hashString
 */
function sha512(hashString) {
  return crypto.createHash('sha512').update(hashString).digest('hex');
}

// easebuzz-lib/hash.js
/**
 * @param {Object} params
 * @param {string} apiName Target sequence name (e.g., 'initiate_payment')
 * @param {string} key Merchant key
 * @param {string} salt Merchant salt
 */
function generateHashValue(params, apiName, key, salt) {
  const fields = HASH_SEQUENCES[apiName];
  if (!fields) {
    throw new Error(`Invalid or unsupported api: "${apiName}"`);
  }

  // Ensure params has key populated
  const data = { ...params, key, merchant_key: key };

  const hashString = fields
    .map(field => {
      const val = data[field];
      return val !== undefined && val !== null ? String(val).trim() : '';
    })
    .join('|') + '|' + salt.trim();

  return sha512(hashString).toLowerCase();
}

function getReverseHashKey(responseBody, salt) {
  const hashString = [
    salt,
    ...REVERSE_HASH_SEQUENCE.map(field => responseBody[field] || '')
  ].join('|');

  return sha512(hashString).toLowerCase();
}

function verifyResponseHash(receivedHash, responseBody, salt) {
  if (typeof receivedHash !== 'string' || !/^[a-f\d]{128}$/i.test(receivedHash)) {
    return false;
  }

  const expectedHash = getReverseHashKey(responseBody, salt);
  const receivedBuffer = Buffer.from(receivedHash, 'hex');
  const expectedBuffer = Buffer.from(expectedHash, 'hex');

  return receivedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(receivedBuffer, expectedBuffer);
}

export {
  sha512,
  generateHashValue,
  getReverseHashKey,
  verifyResponseHash
};
