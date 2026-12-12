import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import Button from '../components/Button.jsx'
import Loading from '../components/Loading.jsx'
import { useSession } from '../context/useSession.js'
import { apiRequest } from '../services/api.js'

export default function LogoutPage() {
  const navigate = useNavigate()
  const { session, refreshSession } = useSession()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (session.status === 'loading') {
    return <section className="auth-page"><Loading label="Checking your session" /></section>
  }

  async function logout() {
    setError('')
    setSubmitting(true)
    try {
      await apiRequest('/auth/logout', { method: 'POST', body: {} })
      await refreshSession()
      navigate('/', { replace: true })
    } catch (requestError) {
      setError(requestError.message || 'Could not sign out. Please try again.')
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-card auth-logout-card">
        <Link className="auth-logo" to="/">Grand Azure</Link>
        <p className="auth-subtitle">{session.role === 'user' && session.authenticated ? 'Are you sure you want to sign out?' : 'You are already signed out.'}</p>
        {error && <div className="alert alert-danger auth-alert" role="alert">{error}</div>}
        {session.role === 'user' && session.authenticated ? <Button className="auth-submit" onClick={logout} disabled={submitting}>{submitting ? 'Signing Out…' : 'Sign Out'}</Button> : <Button to="/" className="auth-submit">Return Home</Button>}
      </div>
    </section>
  )
}
