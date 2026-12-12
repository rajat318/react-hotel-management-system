import { useLocation } from 'react-router'
import Button from './Button.jsx'
import Loading from './Loading.jsx'
import { useSession } from '../context/useSession.js'

export default function BookingAccess({ children }) {
  const { session, refreshSession } = useSession()
  const location = useLocation()

  if (session.status === 'loading') return <section className="section"><Loading label="Checking your session" /></section>
  if (session.status === 'unavailable') {
    return <section className="section booking-state"><p role="alert">Your session could not be checked.</p><Button onClick={refreshSession}>Try again</Button></section>
  }
  if (!session.authenticated || session.role !== 'user') {
    return <section className="section booking-state"><h1>Sign in to continue</h1><p>A customer account is required for bookings and invoices.</p><Button to="/login" state={{ from: location.pathname + location.search }}>Sign in</Button></section>
  }
  return children(session.user)
}
