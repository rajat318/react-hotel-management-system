import { Outlet } from 'react-router'
import { useSession } from '../context/useSession.js'
import Navbar from './Navbar.jsx'
import Footer from './Footer.jsx'

export default function CustomerLayout({ children, isAuthenticated, hotelName }) {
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
