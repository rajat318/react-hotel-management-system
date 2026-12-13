import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../services/api.js'

export default function useApiResource(path) {
  const [requestId, setRequestId] = useState(0)
  const [result, setResult] = useState({ key: null, data: null, error: null })
  const requestKey = `${path}:${requestId}`

  useEffect(() => {
    if (!path) return
    let active = true

    apiRequest(path)
      .then((response) => {
        if (active) setResult({ key: requestKey, data: response?.data ?? null, error: null })
      })
      .catch((error) => {
        if (active) setResult({ key: requestKey, data: null, error })
      })

    return () => {
      active = false
    }
  }, [path, requestKey])

  const reload = useCallback(() => setRequestId((current) => current + 1), [])
  const currentResult = result.key === requestKey

  return {
    data: currentResult ? result.data : null,
    error: currentResult ? result.error : null,
    loading: Boolean(path) && !currentResult,
    reload,
  }
}
