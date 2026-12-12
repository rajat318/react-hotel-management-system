import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import Button from '../components/Button.jsx'
import { useSession } from '../context/useSession.js'
import { apiRequest } from '../services/api.js'

function safeDestination(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && value !== '/login'
    ? value
    : '/account'
}

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { refreshSession } = useSession()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submitLogin(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    const form = event.currentTarget
    const fields = new FormData(form)
    try {
      await apiRequest('/auth/login', {
        method: 'POST',
        body: { email: fields.get('email'), password: fields.get('password') },
      })
      await refreshSession()
      navigate(safeDestination(location.state?.from), { replace: true })
    } catch (requestError) {
      if (requestError.code === 'INVALID_CREDENTIALS') setError('Invalid email or password.')
      else if (requestError.code === 'VALIDATION_ERROR') setError(requestError.message)
      else setError(requestError.message || 'Sign-in failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-card">
        <Link className="auth-logo" to="/">Grand Azure</Link>
        <p className="auth-subtitle">Sign in to your account</p>
        {error && <div className="alert alert-danger auth-alert" role="alert">{error}</div>}
        <form onSubmit={submitLogin}>
          <div className="form-group">
            <label htmlFor="login-email">Email Address</label>
            <input id="login-email" type="email" name="email" autoComplete="email" required autoFocus placeholder="you@example.com" />
          </div>
          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <input id="login-password" type="password" name="password" autoComplete="current-password" required placeholder="Enter your password" />
          </div>
          <div className="auth-recovery-link"><Link to="/forgot-password">Forgot Password?</Link></div>
          <Button className="auth-submit" type="submit" disabled={submitting}>{submitting ? 'Signing In…' : 'Sign In'}</Button>
        </form>
        <p className="auth-switch">Don't have an account? <Link to="/register">Register</Link></p>
        <Link className="auth-home-link" to="/">← Back to Home</Link>
      </div>
    </section>
  )
}
