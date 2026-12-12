import { useState } from 'react'
import Button from '../components/Button.jsx'
import { usePublicSettings } from '../context/usePublicSettings.js'
import { ManagementState } from './ManagementUI.jsx'
import { useAdminMutation, useManagementResource } from './useAdminManagement.js'

export default function AdminSettingsPage() {
  const resource = useManagementResource('/admin/settings')
  const { reload: reloadPublic } = usePublicSettings()
  const { mutate, busy, error } = useAdminMutation()
  const [notice, setNotice] = useState('')
  if (resource.loading || resource.error) return <ManagementState resource={resource} label="Loading hotel settings" />
  const settings = resource.data

  async function save(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setNotice('')
    const body = {
      hotel_name: fields.get('hotel_name'),
      hotel_email: fields.get('hotel_email'),
      hotel_phone: fields.get('hotel_phone'),
      hotel_address: fields.get('hotel_address'),
      maintenance_mode: fields.has('maintenance_mode'),
    }
    if (await mutate('/admin/settings', 'PATCH', body)) {
      setNotice('Hotel settings saved.')
      resource.reload()
      reloadPublic()
    }
  }
  return <div className="admin-dashboard management-page">
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <section className="card admin-dashboard-panel management-editor">
      <h2>Hotel information</h2>
      <form onSubmit={save}>
        <fieldset className="management-fields" disabled={busy}>
          <label>Hotel name<input name="hotel_name" defaultValue={settings.hotel_name} maxLength={150} required /></label>
          <label>Contact email<input name="hotel_email" type="email" defaultValue={settings.hotel_email} maxLength={150} /></label>
          <label>Contact phone<input name="hotel_phone" type="tel" defaultValue={settings.hotel_phone} maxLength={32} /></label>
          <label className="management-wide">Address<textarea name="hotel_address" defaultValue={settings.hotel_address} maxLength={500} rows={3} /></label>
          <label className="admin-settings-toggle management-wide">
            <input name="maintenance_mode" type="checkbox" defaultChecked={settings.maintenance_mode} />
            <span>Maintenance mode</span>
          </label>
          <p className="management-wide">Show guests a maintenance page while keeping the admin panel accessible.</p>
        </fieldset>
        <div className="management-actions"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</Button></div>
      </form>
    </section>
  </div>
}
