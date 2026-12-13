import { useLayoutEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useSession } from '../context/useSession.js'
import Navbar from './Navbar.jsx'
import Footer from './Footer.jsx'

export default function CustomerLayout({ children, isAuthenticated, hotelName }) {
  const { pathname, hash } = useLocation()
  // Reset before paint on page changes, leaving filters and anchor jumps alone.
  useLayoutEffect(() => {
    if (!hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname, hash])

  const { session } = useSession()
  const customerIsAuthenticated = isAuthenticated ?? (session.role === 'user' && session.authenticated)

  return (
    <div className="customer-layout">
      <Navbar isAuthenticated={customerIsAuthenticated} hotelName={hotelName} />
      <main className="customer-main">{children ?? <Outlet />}</main>
      <Footer />
    </div>
  )
}
