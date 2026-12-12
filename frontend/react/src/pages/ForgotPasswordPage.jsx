import { useRef, useState } from 'react'
import { Link } from 'react-router'
import Button from '../components/Button.jsx'
import { apiRequest } from '../services/api.js'

export default function ForgotPasswordPage() {
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (pending.current) return
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()

    pending.current = true
    setBusy(true)
    setError('')
    try {
      const { data } = await apiRequest('/auth/forgot-password', { method: 'POST', body: { email } })
      setMessage(data.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-card">
        <Link className="auth-logo" to="/">Grand Azure</Link>
        <h1 className="auth-recovery-title">Forgot password?</h1>
        {message ? <p className="alert alert-success auth-alert" role="status">{message}</p> : (
          <>
            <p className="auth-subtitle">Enter the email address for your customer account.</p>
            {error && <p className="alert alert-danger auth-alert" role="alert">{error}</p>}
            <form onSubmit={submit}>
              <div className="form-group">
                <label htmlFor="forgot-email">Email address</label>
                <input id="forgot-email" name="email" type="email" autoComplete="email" maxLength={150} required disabled={busy} />
              </div>
              <Button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Send reset link'}</Button>
            </form>
          </>
        )}
        <Link className="auth-home-link" to="/login">Back to sign in</Link>
      </div>
    </section>
  )
}
