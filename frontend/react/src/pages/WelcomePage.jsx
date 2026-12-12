import Button from '../components/Button.jsx'

export default function WelcomePage() {
  return (
    <section className="foundation-page">
      <p className="eyebrow">Grand Azure Hotel</p>
      <h1>React UI foundation is ready</h1>
      <p className="description">
        Shared customer and admin layouts are ready. Hotel pages and data-backed
        features will be migrated in later phases.
      </p>
      <Button to="/__preview" variant="outline">Preview shared components</Button>
    </section>
  )
}
