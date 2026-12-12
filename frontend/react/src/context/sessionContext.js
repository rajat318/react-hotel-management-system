import { createContext } from 'react'

export const initialSession = {
  status: 'loading',
  authenticated: false,
  role: null,
  user: null,
}

export const SessionContext = createContext({
  session: initialSession,
  refreshSession: async () => initialSession,
})
