export const MANDATORY_FIELDS = Object.freeze({
  initiate_payment: Object.freeze([
    'txnid',
    'amount',
    'productinfo',
    'firstname',
    'email',
    'phone',
    'surl',
    'furl'
  ]),
  transaction: Object.freeze(['txnid']),
  transaction_date: Object.freeze(['start_date', 'end_date']),
  refund: Object.freeze(['easebuzz_id', 'refund_amount', 'merchant_refund_id']),
  refund_status: Object.freeze(['easebuzz_id']),
  payout: ['start_date','end_date'],
  easy_collect: Object.freeze(['name', 'phone', 'amount'])
});
