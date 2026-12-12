import Button from '../components/Button.jsx'
import CustomerLayout from '../components/CustomerLayout.jsx'
import FacilityCard from '../components/FacilityCard.jsx'
import Loading from '../components/Loading.jsx'
import RoomCard from '../components/RoomCard.jsx'

export function CustomerComponentPreviewPage() {
  return (
    <CustomerLayout>
      <section className="section component-preview">
        <header className="section-header">
          <span className="tag">Shared components</span>
          <h1>Customer UI preview</h1>
          <p>Empty states below demonstrate component rendering without sample hotel records.</p>
        </header>

        <div className="preview-actions">
          <Button>Gold button</Button>
          <Button variant="outline">Outline button</Button>
          <Loading label="Loading state preview" />
        </div>

        <div className="preview-grid preview-grid-rooms">
          <RoomCard />
          <FacilityCard />
        </div>
      </section>
    </CustomerLayout>
  )
}
