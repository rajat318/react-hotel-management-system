import { createContext } from 'react'

export const PublicSettingsContext = createContext({
  settings: null,
  loading: true,
  error: null,
  reload: () => {},
})
