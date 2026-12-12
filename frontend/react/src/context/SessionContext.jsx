import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../services/api.js'
import { initialSession, SessionContext } from './sessionContext.js'

export function SessionProvider({ children }) {
  const [session, setSession] = useState(initialSession)

  const loadSession = useCallback(async (shouldCommit = () => true) => {
    try {
      const response = await apiRequest('/auth/session')
      const data = response?.data ?? {}
      const nextSession = {
        status: 'ready',
        authenticated: data.authenticated === true,
        role: data.role ?? null,
        user: data.user ?? null,
      }
      if (shouldCommit()) setSession(nextSession)
      return nextSession
    } catch {
      const unavailableSession = {
        status: 'unavailable',
        authenticated: false,
        role: null,
        user: null,
      }
      if (shouldCommit()) setSession(unavailableSession)
      return unavailableSession
    }
  }, [])

  const refreshSession = useCallback(() => loadSession(), [loadSession])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => loadSession(() => active))
    return () => {
      active = false
    }
  }, [loadSession])

  return (
    <SessionContext.Provider value={{ session, refreshSession }}>
      {children}
    </SessionContext.Provider>
  )
}
