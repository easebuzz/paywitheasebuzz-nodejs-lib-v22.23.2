// easebuzz-lib/config.js

const ENV_CONFIG = {
  test: {
    pay: 'https://testpay.easebuzz.in',
    dashboard: 'https://testdashboard.easebuzz.in'
  },
  prod: {
    pay: 'https://pay.easebuzz.in',
    dashboard: 'https://dashboard.easebuzz.in'
  }
};

const ENDPOINTS = {
  pay: {
    initiate_payment: '/payment/initiateLink'
  },
  dashboard: {
    transaction: '/transaction/v2.1/retrieve',
    transaction_date: '/transaction/v2/retrieve/date',
    refund: '/transaction/v2/refund',
    refund_status: '/refund/v1/retrieve',
    payout: '/settlements/v1/retrieve',
    easy_collect: '/easycollect/v1/create'
  }
};

export function getApiUrl(apiName, env, customUrl = '') {
  if (customUrl && typeof customUrl === 'string' && customUrl.trim()) {
    return { isValid: true, url: customUrl.trim() };
  }

  // Look up apiName inside 'pay' or 'dashboard'
  const domain = Object.keys(ENDPOINTS).find((key) => apiName in ENDPOINTS[key]);
  if (!domain) {
    return {
      isValid: false,
      error: {
        action: 'error',
        data: {
          status: 0,
          error_desc: `Invalid or missing URL configuration for ${apiName}`,
          data: 'Configuration error'
        }
      }
    };
  }

  const easebuzzEnv = ['prod', 'production'].includes(
    String(env || process.env.EASEBUZZ_ENV || 'test').trim().toLowerCase()
  )
    ? 'prod'
    : 'test';

  const envConfig = ENV_CONFIG[easebuzzEnv] || ENV_CONFIG.test;
  const endpointUrl = `${envConfig[domain]}${ENDPOINTS[domain][apiName]}`;

  return {
    isValid: true,
    url: endpointUrl
  };
}

const defaultConfig = {
  env: ['prod', 'production'].includes(String(process.env.EASEBUZZ_ENV || '').trim().toLowerCase())
    ? 'prod'
    : 'test',
  key: (process.env.EASEBUZZ_KEY || '').trim(),
  salt: (process.env.EASEBUZZ_SALT || '').trim(),
  iframe: (process.env.EASEBUZZ_IFRAME || '0').trim(),
  ENDPOINTS,
  getApiUrl
};

export { defaultConfig as config, ENDPOINTS };