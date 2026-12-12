import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <section className="foundation-page">
      <p className="eyebrow">Grand Azure Hotel</p>
      <h1>Page not found</h1>
      <p className="description">That route is not part of the foundation yet.</p>
      <Link className="home-link" to="/">Return to the app</Link>
    </section>
  )
}
