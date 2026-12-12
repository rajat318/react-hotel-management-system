import { useContext } from 'react'
import { SessionContext } from './sessionContext.js'

export function useSession() {
  return useContext(SessionContext)
}
