/**
 * Sends a POST request with either form-urlencoded or JSON body.
 *
 * @param {string} url Easebuzz API URL
 * @param {Object} payload Payload key-value pairs or object
 * @param {'form'|'json'} [format='form'] Request body format
 * @returns {Promise<Object>} API Response
 */
export async function postRequest(url, payload = {}, format = 'form') {
  let body;
  let contentType;

  if (format === 'json') {
    contentType = 'application/json';
    body = JSON.stringify(payload);
  } else {
    contentType = 'application/x-www-form-urlencoded';
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(payload)) {
      if (value !== '' && value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    }
    body = params.toString();
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': contentType,
        'Accept': 'application/json'
      },
      body
    });

    const contentTypeHeader = response.headers.get('content-type') || '';
    if (contentTypeHeader.includes('application/json')) {
      return await response.json();
    }

    const textResponse = await response.text();
    return {
      status: 0,
      message: 'Non-JSON server response received',
      raw: textResponse
    };
  } catch (error) {
    return { status: 0, message: error.message };
  }
}