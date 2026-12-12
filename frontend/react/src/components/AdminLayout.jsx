import { useState } from 'react'
import { NavLink, Link } from 'react-router'
import Button from './Button.jsx'

const adminNavGroups = [
  {
    label: 'Main',
    links: [{ label: 'Dashboard', to: '/admin/dashboard', icon: 'DB' }],
  },
  {
    label: 'Manage',
    links: [
      { label: 'Rooms', to: '/admin/rooms', icon: 'RM' },
      { label: 'Bookings', to: '/admin/bookings', icon: 'BK' },
      { label: 'Staff', to: '/admin/staff', icon: 'ST' },
      { label: 'Users', to: '/admin/users', icon: 'US' },
      { label: 'Reviews', to: '/admin/reviews', icon: 'RV' },
    ],
  },
  {
    label: 'System',
    links: [
      { label: 'Settings', to: '/admin/settings', icon: 'SE' },
      { label: 'Reports', to: '/admin/reports', icon: 'RP' },
    ],
  },
]

export default function AdminLayout({ children, title = 'Dashboard', adminName = 'Admin', onLogout }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const initial = adminName.trim().charAt(0).toUpperCase() || 'A'

  return (
    <div className="admin-shell">
      <aside className={`sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <Link className="sidebar-logo" to="/admin/dashboard" onClick={() => setSidebarOpen(false)}>
          Grand Azure
          <small>Admin Panel</small>
        </Link>

        <nav className="sidebar-nav" aria-label="Admin navigation">
          {adminNavGroups.map((group) => (
            <section className="sidebar-nav-group" key={group.label}>
              <h2 className="nav-group-label">{group.label}</h2>
              {group.links.map(({ label, to, icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) => (isActive ? 'active' : undefined)}
                >
                  <span className="icon" aria-hidden="true">{icon}</span>
                  {label}
                </NavLink>
              ))}
            </section>
          ))}
          <Link className="sidebar-site-link" to="/" onClick={() => setSidebarOpen(false)}>
            <span className="icon" aria-hidden="true">VS</span>
            View Site
          </Link>
        </nav>

        <div className="sidebar-bottom">
          {onLogout ? (
            <Button className="sidebar-logout" variant="dark" onClick={onLogout}>
              <span aria-hidden="true">LG</span> Logout
            </Button>
          ) : (
            <Link className="sidebar-logout" to="/admin/logout" onClick={() => setSidebarOpen(false)}>
              <span aria-hidden="true">LG</span> Logout
            </Link>
          )}
        </div>
      </aside>

      {sidebarOpen && (
        <button
          className="admin-sidebar-backdrop"
          type="button"
          aria-label="Close admin navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="main-content">
        <header className="topbar">
          <button
            className="admin-menu-toggle"
            type="button"
            aria-label={sidebarOpen ? 'Close admin navigation' : 'Open admin navigation'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
          <h1>{title}</h1>
          <div className="admin-info">
            <span className="admin-welcome">Welcome, {adminName}</span>
            <span className="avatar" aria-label={`Signed in as ${adminName}`}>{initial}</span>
          </div>
        </header>
        <main className="content-area">{children}</main>
      </div>
    </div>
  )
}
