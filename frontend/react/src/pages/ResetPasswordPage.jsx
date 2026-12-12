import { useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import Button from '../components/Button.jsx'
import { useSession } from '../context/useSession.js'
import { apiRequest } from '../services/api.js'

function ResetPasswordForm({ token, hash }) {
  const { refreshSession } = useSession()

  const [linkRejected, setLinkRejected] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const pending = useRef(false)

  useLayoutEffect(() => {
    if (hash && window.location.hash === hash) {
      // Keep the token in this page's memory and remove it from the current history entry.
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    }
  }, [hash])

  const invalidLink = linkRejected || !/^[0-9a-f]{64}$/.test(token ?? '')

  async function submit(event) {
    event.preventDefault()
    if (pending.current || invalidLink) return
    const fields = new FormData(event.currentTarget)
    const password = String(fields.get('password') ?? '')
    const confirm = String(fields.get('confirm_password') ?? '')
    if (password !== confirm) {
      setError('The passwords must match.')
      return
    }
    if ([...password].length < 15 || new TextEncoder().encode(password).length > 72 || !password.trim()) {
      setError('Use at least 15 characters and at most 72 bytes, with some non-space characters.')
      return
    }

    pending.current = true
    setBusy(true)
    setError('')
    try {
      const { data } = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: { token, password, confirm_password: confirm },
      })
      await refreshSession()
      setMessage(data.message)
    } catch (requestError) {
      setError(requestError.message)
      if (requestError.code === 'INVALID_RESET_TOKEN') setLinkRejected(true)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <section className="auth-page">
      <div className="auth-card">
        <Link className="auth-logo" to="/">Grand Azure</Link>
        <h1 className="auth-recovery-title">Reset your password</h1>
        {message ? (
          <>
            <p className="alert alert-success auth-alert" role="status">{message}</p>
            <Button className="auth-submit" to="/login">Sign in</Button>
          </>
        ) : invalidLink ? (
          <>
            <p className="alert alert-danger auth-alert" role="alert">{error || 'Open the link from your reset email or request a new one.'}</p>
            <Button className="auth-submit" to="/forgot-password">Request a new link</Button>
          </>
        ) : (
          <>
            <p className="auth-subtitle" id="reset-password-hint">Choose a password with at least 15 characters.</p>
            {error && <p className="alert alert-danger auth-alert" role="alert">{error}</p>}
            <form onSubmit={submit}>
              <div className="form-group">
                <label htmlFor="reset-password">New password</label>
                <input id="reset-password" name="password" type="password" autoComplete="new-password"
                  aria-describedby="reset-password-hint" minLength={15} maxLength={72} required disabled={busy} />
              </div>
              <div className="form-group">
                <label htmlFor="reset-confirm">Confirm new password</label>
                <input id="reset-confirm" name="confirm_password" type="password" autoComplete="new-password"
                  minLength={15} maxLength={72} required disabled={busy} />
              </div>
              <Button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</Button>
            </form>
          </>
        )}
        {!message && <Link className="auth-home-link" to="/login">Back to sign in</Link>}
      </div>
    </section>
  )
}

export default function ResetPasswordPage() {
  const { hash, key } = useLocation()
  const token = new URLSearchParams(hash.slice(1)).get('token')
  return <ResetPasswordForm key={key + hash} token={token} hash={hash} />
}
