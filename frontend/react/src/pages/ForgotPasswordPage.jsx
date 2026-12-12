import { Link } from 'react-router'

export default function ForgotPasswordPage() {
  return (
    <section className="auth-page">
      <div className="auth-card">
        <Link className="auth-logo" to="/">Grand Azure</Link>
        <h1 className="auth-recovery-title">Password recovery</h1>
        <p className="auth-subtitle">Email password recovery is disabled. Please contact the hotel for assistance.</p>
        <Link className="auth-home-link" to="/login">Back to sign in</Link>
      </div>
    </section>
  )
}
