import { useState } from 'react'
import { Link } from 'react-router'
import Button from '../components/Button.jsx'
import { apiRequest } from '../services/api.js'

export default function RegisterPage() {
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submitRegistration(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password') || '')
    const confirmation = String(fields.get('confirm_password') || '')
    if (password !== confirmation) {
      setError('Passwords do not match.')
      form.elements.confirm_password.focus()
      return
    }
    if ([...password].length < 15 || new TextEncoder().encode(password).length > 72 || !password.trim()) {
      setError('Use at least 15 characters and at most 72 bytes, with some non-space characters.')
      form.elements.password.focus()
      return
    }

    setSubmitting(true)
    try {
      const response = await apiRequest('/auth/register', {
        method: 'POST',
        body: {
          name: fields.get('name'),
          email: fields.get('email'),
          phone: fields.get('phone'),
          password,
          confirm_password: confirmation,
        },
      })
      setSuccess(response?.data?.message || 'Account created successfully. You can now sign in.')
      form.reset()
    } catch (requestError) {
      if (requestError.code === 'EMAIL_EXISTS') setError('Email already registered.')
      else if (['PASSWORD_MISMATCH', 'WEAK_PASSWORD', 'VALIDATION_ERROR'].includes(requestError.code)) setError(requestError.message)
      else setError(requestError.message || 'Registration failed. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-page auth-page-register">
      <div className="auth-card auth-card-register">
        <Link className="auth-logo" to="/">Grand Azure</Link>
        <p className="auth-subtitle">Create your account</p>
        {error && <div className="alert alert-danger auth-alert" role="alert">{error}</div>}
        {success && <div className="alert alert-success auth-alert" role="status">{success} <Link to="/login">Login now</Link></div>}
        <form onSubmit={submitRegistration}>
          <div className="form-group">
            <label htmlFor="register-name">Full Name</label>
            <input id="register-name" type="text" name="name" autoComplete="name" required placeholder="John Doe" />
          </div>
          <div className="form-group">
            <label htmlFor="register-email">Email Address</label>
            <input id="register-email" type="email" name="email" autoComplete="email" required placeholder="you@example.com" />
          </div>
          <div className="form-group">
            <label htmlFor="register-phone">Phone Number</label>
            <input id="register-phone" type="tel" name="phone" autoComplete="tel" placeholder="+91 9876543210" />
          </div>
          <div className="auth-password-grid">
            <div className="form-group">
              <label htmlFor="register-password">Password</label>
              <input id="register-password" type="password" name="password" autoComplete="new-password" minLength={15} maxLength={72} required placeholder="At least 15 characters" />
            </div>
            <div className="form-group">
              <label htmlFor="register-confirm-password">Confirm Password</label>
              <input id="register-confirm-password" type="password" name="confirm_password" autoComplete="new-password" minLength={15} maxLength={72} required placeholder="Repeat password" />
            </div>
          </div>
          <Button className="auth-submit" type="submit" disabled={submitting}>{submitting ? 'Creating Account…' : 'Create Account'}</Button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Login</Link></p>
      </div>
    </section>
  )
}
