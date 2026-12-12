import { useContext } from 'react'
import { PublicSettingsContext } from './publicSettingsContext.js'

export function usePublicSettings() {
  return useContext(PublicSettingsContext)
}
