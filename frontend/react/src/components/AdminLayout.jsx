import { useEffect, useRef, useState } from 'react'
import { NavLink, Link } from 'react-router'
import Button from './Button.jsx'

export default function AdminLayout({ children, title = 'Dashboard', adminName, onLogout, signingOut }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const toggle = useRef(null)
  const initial = adminName.trim().charAt(0).toUpperCase() || 'A'

  useEffect(() => {
    if (!sidebarOpen) return
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setSidebarOpen(false)
        toggle.current?.focus()
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [sidebarOpen])

  return (
    <div className="admin-shell">
      <aside id="admin-sidebar" className={sidebarOpen ? 'sidebar is-open' : 'sidebar'}>
        <Link className="sidebar-logo" to="/admin/dashboard" onClick={() => setSidebarOpen(false)}>
          Grand Azure
          <small>Admin Panel</small>
        </Link>
        <nav className="sidebar-nav" aria-label="Admin navigation">
          <NavLink to="/admin/dashboard" onClick={() => setSidebarOpen(false)}>Dashboard</NavLink>
          <NavLink to="/admin/rooms" onClick={() => setSidebarOpen(false)}>Rooms</NavLink>
          <NavLink to="/admin/bookings" onClick={() => setSidebarOpen(false)}>Bookings</NavLink>
          <NavLink to="/admin/customers" onClick={() => setSidebarOpen(false)}>Customers</NavLink>
          <NavLink to="/admin/staff" onClick={() => setSidebarOpen(false)}>Staff</NavLink>
          <NavLink to="/admin/reviews" onClick={() => setSidebarOpen(false)}>Reviews</NavLink>
          <NavLink to="/admin/reports" onClick={() => setSidebarOpen(false)}>Reports</NavLink>
          <NavLink to="/admin/settings" onClick={() => setSidebarOpen(false)}>Settings</NavLink>
          <Link className="sidebar-site-link" to="/" onClick={() => setSidebarOpen(false)}>View customer site</Link>
        </nav>
        <div className="sidebar-bottom">
          <Button className="sidebar-logout" variant="dark" onClick={onLogout} disabled={signingOut}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </aside>
      {sidebarOpen && <button className="admin-sidebar-backdrop" type="button" aria-label="Close admin navigation"
        onClick={() => { setSidebarOpen(false); toggle.current?.focus() }} />}
      <div className="main-content">
        <header className="topbar">
          <button ref={toggle} className="admin-menu-toggle" type="button" aria-controls="admin-sidebar"
            aria-label={sidebarOpen ? 'Close admin navigation' : 'Open admin navigation'} aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}>
            <span /><span /><span />
          </button>
          <h1>{title}</h1>
          <div className="admin-info">
            <span className="admin-welcome">{adminName}</span>
            <span className="avatar" aria-label={'Signed in as ' + adminName}>{initial}</span>
          </div>
        </header>
        <main className="content-area">{children}</main>
      </div>
    </div>
  )
}
