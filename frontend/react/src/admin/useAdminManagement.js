import { useEffect, useRef, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { apiRequest, getCsrfToken } from '../services/api.js'
import useApiResource from '../hooks/useApiResource.js'

export function useManagementResource(path) {
  const resource = useApiResource(path)
  const { reload: reloadSession } = useOutletContext()
  const unauthorized = resource.error?.status === 401
  useEffect(() => {
    if (unauthorized) reloadSession()
  }, [unauthorized, reloadSession])
  return resource
}

export function useAdminMutation() {
  const { reload: reloadSession } = useOutletContext()
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function mutate(path, method, body) {
    if (pending.current) return null
    pending.current = true
    setBusy(true)
    setError('')
    const options = { method, body }
    try {
      try {
        return (await apiRequest(path, options)).data
      } catch (requestError) {
        if (requestError.code !== 'CSRF_INVALID') throw requestError
        await getCsrfToken({ admin: true, refresh: true })
        return (await apiRequest(path, options)).data
      }
    } catch (requestError) {
      if (requestError.status === 401) reloadSession()
      setError(requestError.message)
      return null
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { mutate, busy, error }
}

export function useAdminList(path) {
  const [search, setSearch] = useSearchParams()
  const resource = useManagementResource(path + '?' + search.toString())
  return { ...resource, search, setSearch }
}
