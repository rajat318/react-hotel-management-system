import { useRef, useState } from 'react'
import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router'
import AdminLayout from '../components/AdminLayout.jsx'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import useApiResource from '../hooks/useApiResource.js'
import { apiRequest, clearCsrfToken, getCsrfToken } from '../services/api.js'

async function adminPost(path, body) {
  try {
    await apiRequest(path, { method: 'POST', body })
  } catch (error) {
    if (error.code !== 'CSRF_INVALID') throw error
    await getCsrfToken({ admin: true, refresh: true })
    await apiRequest(path, { method: 'POST', body })
  }
  clearCsrfToken({ admin: true })
}

export function AdminSessionRoutes() {
  const resource = useApiResource('/admin/auth/session')
  return <Outlet context={resource} />
}

function AdminSessionStatus({ resource }) {
  return <main className="admin-session-state">
    {resource.loading ? <Loading label="Checking admin session" /> : (
      <><p role="alert">{resource.error.message}</p><Button onClick={resource.reload}>Try again</Button></>
    )}
  </main>
}

const adminTitles = {
  rooms: 'Rooms', bookings: 'Bookings', customers: 'Customers', staff: 'Staff',
  reviews: 'Reviews', reports: 'Reports', settings: 'Settings',
}

export function ProtectedAdminRoutes() {
  const resource = useOutletContext()
  const { pathname } = useLocation()
  const title = adminTitles[pathname.split('/')[2]] ?? 'Dashboard'
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function logout() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await adminPost('/admin/auth/logout', {})
      resource.reload()
    } catch (requestError) {
      if (requestError.status === 401) resource.reload()
      else setError(requestError.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  if (resource.loading || resource.error) return <AdminSessionStatus resource={resource} />
  if (!resource.data.authenticated) return <Navigate to="/login" replace />

  return (
    <AdminLayout title={title} adminName={resource.data.user.name} onLogout={logout} signingOut={busy}>
      {error && <p className="alert alert-danger" role="alert">{error}</p>}
      <Outlet context={resource} />
    </AdminLayout>
  )
}
