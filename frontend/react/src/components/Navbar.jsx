import { useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router'
import Button from './Button.jsx'

const customerLinks = [
  { label: 'Home', to: '/' },
  { label: 'Rooms', to: '/rooms' },
  { label: 'Facilities', to: '/facilities' },
  { label: 'About', to: '/about' },
]

export default function Navbar({ isAuthenticated = false, hotelName = 'Grand Azure Hotel' }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const { pathname, search, state } = useLocation()
  const from = pathname === '/login' ? state?.from : pathname + search
  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="customer-header">
      <nav className="navbar" aria-label="Main navigation">
        <Link className="logo" to="/" onClick={closeMenu} aria-label={`${hotelName} home`}>
          Grand<span>Azure</span>
        </Link>

        <button
          className="navbar-menu-toggle"
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="customer-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>

        <div id="customer-navigation" className={`nav-links${menuOpen ? ' is-open' : ''}`}>
          {customerLinks.map(({ label, to }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={closeMenu}
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              {label}
            </NavLink>
          ))}

          {isAuthenticated ? (
            <>
              <NavLink to="/my-bookings" onClick={closeMenu}>My Bookings</NavLink>
              <NavLink to="/account" onClick={closeMenu} className={({ isActive }) => (isActive ? 'active' : undefined)}>
                My Account
              </NavLink>
              <Button to="/logout" variant="outline" size="sm" onClick={closeMenu}>
                Logout
              </Button>
            </>
          ) : (
            <>
              <Button to="/login" state={{ from }} variant="outline" size="sm" onClick={closeMenu}>
                Login
              </Button>
              <Button to="/register" state={{ from }} size="sm" onClick={closeMenu}>
                Register
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  )
}
