import useApiResource from '../hooks/useApiResource.js'
import { PublicSettingsContext } from './publicSettingsContext.js'

export default function PublicSettingsProvider({ children }) {
  const { data, loading, error, reload } = useApiResource('/settings/public')

  return (
    <PublicSettingsContext.Provider value={{ settings: data, loading, error, reload }}>
      {children}
    </PublicSettingsContext.Provider>
  )
}
