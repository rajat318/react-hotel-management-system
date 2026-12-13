import { Outlet, useMatch } from 'react-router'
import { usePublicSettings } from '../context/usePublicSettings.js'
import MaintenancePage from '../pages/MaintenancePage.jsx'
import Loading from './Loading.jsx'
import CustomerLayout from './CustomerLayout.jsx'

export default function PublicSiteLayout() {
  const { settings, loading } = usePublicSettings()

  const login = useMatch('/login')
  if (loading) {
    return (
      <main className="public-loading-shell">
        <Loading label="Loading hotel information" />
      </main>
    )
  }

  if (settings?.maintenanceMode && !login) return <MaintenancePage />

  return (
    <CustomerLayout hotelName={settings?.hotel?.name}>
      <Outlet />
    </CustomerLayout>
  )
}
