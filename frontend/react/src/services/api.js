const API_BASE_URL = '/react-hotel-management-system/api/v1'

const csrfStates = new Map()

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

async function fetchApi(path, options, read = readResponse) {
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
  return read(response)
}

export function apiDownload(path) {
  return fetchApi(path, { headers: { Accept: 'text/csv' } }, async (response) => {
    if (!response.ok) return readResponse(response)
    if (!response.headers.get('Content-Type')?.startsWith('text/csv')) {
      throw new ApiError('The report did not return a CSV file.')
    }
    return response.blob()
  })
}

export async function getCsrfToken({ refresh = false, admin = false } = {}) {
  const scope = admin ? '/admin/auth/csrf' : '/auth/csrf'
  if (!csrfStates.has(scope)) csrfStates.set(scope, { token: null, promise: null })
  const state = csrfStates.get(scope)
  if (state.token && !refresh) return state.token
  if (state.promise) return state.promise

  state.promise = (async () => {
    const payload = await fetchApi(scope, { headers: { Accept: 'application/json' } })
    const token = payload?.data?.csrfToken
    if (typeof token !== 'string' || token.length < 32) {
      throw new ApiError('The API did not provide a valid request token.', { code: 'CSRF_UNAVAILABLE' })
    }
    state.token = token
    return token
  })()

  try {
    return await state.promise
  } finally {
    state.promise = null
  }
}

export function clearCsrfToken({ admin = false } = {}) {
  csrfStates.delete(admin ? '/admin/auth/csrf' : '/auth/csrf')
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
    headers.set('X-CSRF-Token', await getCsrfToken({ admin: path.startsWith('/admin/') }))
  }

  return fetchApi(path, { ...requestOptions, headers, body: requestBody })
}
