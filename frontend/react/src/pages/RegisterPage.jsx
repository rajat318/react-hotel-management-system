import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import Button from '../components/Button.jsx'
import { apiRequest } from '../services/api.js'
import { useSession } from '../context/useSession.js'
import { bookingReturn } from '../services/bookingReturn.js'

function passwordError(value) {
  if (!value.trim()) return 'Enter a password that is not blank.'
  if (value.includes('\0')) return 'Remove the null character from your password.'
  if ([...value].length < 6) return 'Your password needs at least 6 characters.'
  if (new TextEncoder().encode(value).length > 72) {
    return 'Use at most 72 bytes. Some characters, such as emoji, use several bytes.'
  }
  return ''
}

function PasswordField({ confirm = false, error, visible, onToggle }) {
  const id = confirm ? 'register-confirm-password' : 'register-password'
  const label = confirm ? 'Confirm Password' : 'Password'
  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <div className="register-secret">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          name={confirm ? 'confirm_password' : 'password'}
          autoComplete="new-password"
          spellCheck={false}
          autoCapitalize="none"
          required
          placeholder={confirm ? 'Repeat password' : 'Enter password'}
          aria-invalid={!!error}
          aria-describedby={error ? id + '-error' : confirm ? undefined : 'password-hint'}
        />
        <button type="button" onClick={onToggle} aria-controls={id}
          aria-label={(visible ? 'Hide ' : 'Show ') + (confirm ? 'password confirmation' : 'password')}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M3 3L21 21" />}
          </svg>
        </button>
      </div>
      {!confirm && <small id="password-hint">At least 6 characters.</small>}
      {error && <small id={id + '-error'} className="register-error" role="alert">{error}</small>}
    </div>
  )
}

export default function RegisterPage() {
  const [visible, setVisible] = useState({})
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const { state } = useLocation()
  const { refreshSession } = useSession()
  const [created, setCreated] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function submitRegistration(event) {
    event.preventDefault()
    if (submitting || created) return
    setError('')
    const form = event.currentTarget
    const fields = new FormData(form)
    const password = String(fields.get('password') || '')
    const confirmation = String(fields.get('confirm_password') || '')
    const invalid = {}
    const name = fields.get('name').trim()
    const email = fields.get('email').trim()
    if (!name || [...name].length > 100) invalid.name = 'Enter your name using 1 to 100 characters.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || [...email].length > 150 || form.elements.email.validity.typeMismatch) {
      invalid.email = 'Enter a valid email address of up to 150 characters.'
    }
    if ([...fields.get('phone').trim()].length > 20) invalid.phone = 'Use at most 20 characters for your phone number.'
    const problem = passwordError(password)
    if (problem) invalid.password = problem
    if (!confirmation) invalid.confirm_password = 'Repeat your password.'
    else if (password !== confirmation) invalid.confirm_password = 'Passwords do not match.'
    setErrors(invalid)
    const first = Object.keys(invalid)[0]
    if (first) {
      form.elements[first].focus()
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
      form.reset()
      setVisible({})
      const session = await refreshSession()
      if (session.authenticated && session.role === 'user' && session.user?.id && session.user.id === response.data?.user?.id) {
        navigate(bookingReturn(state?.from), { replace: true })
      } else {
        setCreated(true)
      }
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
        {created && <div className="alert alert-warning auth-alert" role="alert">Your account was created, but we couldn't verify your session. <Link to="/login">Sign in</Link></div>}
        <form noValidate onSubmit={submitRegistration} onChange={({ target }) => {
          setError('')
          setErrors(previous => ({
            ...previous,
            [target.name]: '',
            ...(target.name === 'password' && { confirm_password: '' }),
          }))
        }}>
          <div className="form-group">
            <label htmlFor="register-name">Full Name</label>
            <input id="register-name" type="text" name="name" autoComplete="name" required placeholder="John Doe"
              aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined} />
            {errors.name && <small id="name-error" className="register-error" role="alert">{errors.name}</small>}
          </div>
          <div className="form-group">
            <label htmlFor="register-email">Email Address</label>
            <input id="register-email" type="email" name="email" autoComplete="email" required placeholder="you@example.com"
              aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-error" : undefined} />
            {errors.email && <small id="email-error" className="register-error" role="alert">{errors.email}</small>}
          </div>
          <div className="form-group">
            <label htmlFor="register-phone">Phone Number</label>
            <input id="register-phone" type="tel" name="phone" autoComplete="tel" placeholder="+91 9876543210"
              aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "phone-error" : undefined} />
            {errors.phone && <small id="phone-error" className="register-error" role="alert">{errors.phone}</small>}
          </div>
          <div className="auth-password-grid">
            <PasswordField error={errors.password} visible={visible.password}
              onToggle={() => setVisible({ ...visible, password: !visible.password })} />
            <PasswordField confirm error={errors.confirm_password} visible={visible.confirm}
              onToggle={() => setVisible({ ...visible, confirm: !visible.confirm })} />
          </div>
          <Button className="auth-submit" type="submit" disabled={submitting || created}>{submitting ? 'Creating Account…' : 'Create Account'}</Button>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Login</Link></p>
      </div>
    </section>
  )
}
