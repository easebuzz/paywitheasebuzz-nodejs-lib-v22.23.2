export const HASH_SEQUENCES = {
  initiate_payment: [
    'key',
    'txnid',
    'amount',
    'productinfo',
    'firstname',
    'email',
    'udf1',
    'udf2',
    'udf3',
    'udf4',
    'udf5',
    'udf6',
    'udf7',
    'udf8',
    'udf9',
    'udf10'
  ],
  transaction: ['key', 'txnid'],
  transaction_date: ['key', 'merchant_email', 'start_date', 'end_date'],
  refund: ['key','merchant_refund_id', 'easebuzz_id', 'refund_amount'],
  refund_status: ['key', 'easebuzz_id'],
  payout: ['merchant_key', 'start_date', 'end_date'],
  easy_collect: [
    'key',
    'merchant_txn',
    'name',
    'email',
    'phone',
    'amount',
    'udf1',
    'udf2',
    'udf3',
    'udf4',
    'udf5',
    'message'
  ]
};

export const REVERSE_HASH_SEQUENCE = [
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
];
