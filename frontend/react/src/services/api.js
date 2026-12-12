const API_BASE_URL = '/react-hotel-management-system/api/v1'

let csrfToken = null
let csrfTokenPromise = null

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', details = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

function apiUrl(path) {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

async function readResponse(response) {
  if (response.status === 204) return null

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ApiError(payload?.error?.message || 'The API request failed.', {
      status: response.status,
      code: payload?.error?.code || 'API_ERROR',
      details: payload?.error?.fields || null,
    })
  }
  if (!payload) {
    throw new ApiError('The API returned an invalid response.', {
      status: response.status,
      code: 'INVALID_RESPONSE',
    })
  }
  return payload
}

async function fetchApi(path, options) {
  let response
  try {
    response = await fetch(apiUrl(path), {
      ...options,
      credentials: 'include',
    })
  } catch (error) {
    throw new ApiError('Could not reach the PHP API.', {
      code: 'NETWORK_ERROR',
      details: error,
    })
  }
  return readResponse(response)
}

export async function getCsrfToken({ refresh = false } = {}) {
  if (csrfToken && !refresh) return csrfToken
  if (csrfTokenPromise) return csrfTokenPromise

  csrfTokenPromise = (async () => {
    const headers = new Headers({ Accept: 'application/json' })
    let response
    try {
      response = await fetch(apiUrl('/auth/csrf'), { headers, credentials: 'include' })
    } catch (error) {
      throw new ApiError('Could not reach the PHP API.', {
        code: 'NETWORK_ERROR',
        details: error,
      })
    }

    const payload = await readResponse(response)
    const token = payload?.data?.csrfToken
    if (typeof token !== 'string' || token.length < 32) {
      throw new ApiError('The API did not provide a valid request token.', {
        status: response.status,
        code: 'CSRF_UNAVAILABLE',
      })
    }

    csrfToken = token
    return csrfToken
  })()

  try {
    return await csrfTokenPromise
  } finally {
    csrfTokenPromise = null
  }
}

export function clearCsrfToken() {
  csrfToken = null
  csrfTokenPromise = null
}

/** Send a request to the PHP API. Object bodies are JSON; FormData is passed through. */
export async function apiRequest(path, options = {}) {
  const { body, headers: suppliedHeaders = {}, ...requestOptions } = options
  const headers = new Headers(suppliedHeaders)
  headers.set('Accept', 'application/json')

  let requestBody = body
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData) {
    headers.set('Content-Type', 'application/json')
    requestBody = JSON.stringify(body)
  }

  const method = (requestOptions.method || 'GET').toUpperCase()
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !headers.has('X-CSRF-Token')) {
    headers.set('X-CSRF-Token', await getCsrfToken())
  }

  return fetchApi(path, { ...requestOptions, headers, body: requestBody })
}
