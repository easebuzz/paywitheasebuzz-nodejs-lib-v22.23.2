import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { sha512, generateHashValue, verifyResponseHash } from '../easebuzz-lib/hash.js';
import { validateParamseMandatoryFields } from '../easebuzz-lib/validator.js';

describe('Easebuzz kit helpers', () => {
  test('sha512 returns a 128-character hexadecimal string', () => {
    const hash = sha512('test-value');

    assert.match(hash, /^[a-f0-9]{128}$/);
  });

  test('generateHashValue joins fields with pipes and appends salt', () => {
    const hash = generateHashValue({ key: 'merchant-key', txnid: 'txn-123' }, 'secret-salt', 'transaction');

    assert.equal(hash, sha512('merchant-key|txn-123|secret-salt'));
  });

  test('verifyResponseHash checks the reverse hash sequence', () => {
    const responseBody = {
      status: 'status',
      udf10: 'udf10',
      udf9: 'udf9',
      udf8: 'udf8',
      udf7: 'udf7',
      udf6: 'udf6',
      udf5: 'udf5',
      udf4: 'udf4',
      udf3: 'udf3',
      udf2: 'udf2',
      udf1: 'udf1',
      email: 'email',
      firstname: 'firstname',
      productinfo: 'productinfo',
      amount: 'amount',
      txnid: 'txnid',
      key: 'key'
    };
    const expectedHash = sha512([
      'secret-salt',
      'status',
      'udf10',
      'udf9',
      'udf8',
      'udf7',
      'udf6',
      'udf5',
      'udf4',
      'udf3',
      'udf2',
      'udf1',
      'email',
      'firstname',
      'productinfo',
      'amount',
      'txnid',
      'key'
    ].join('|'));
    const alteredHash = `${expectedHash[0] === '0' ? '1' : '0'}${expectedHash.slice(1)}`;

    assert.equal(verifyResponseHash(expectedHash, responseBody, 'secret-salt'), true);
    assert.equal(verifyResponseHash(alteredHash, responseBody, 'secret-salt'), false);
    assert.equal(verifyResponseHash('invalid', responseBody, 'secret-salt'), false);
  });

  test('validateParams removes empty values and trims strings', () => {
    assert.deepEqual(validateParams({
      name: '  Ada Lovelace  ',
      empty: '',
      whitespace: '   ',
      absent: null,
      missing: undefined,
      amount: 12
    }), {
      name: 'Ada Lovelace',
      amount: 12
    });
  });

  test('validateMandatoryFields reports missing required payload keys', () => {
    assert.deepEqual(validateMandatoryFields({ key: 'merchant-key' }, ['key', 'txnid', 'amount']), [
      'txnid is required',
      'amount is required'
    ]);
  });
});