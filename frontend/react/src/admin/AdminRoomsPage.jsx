import { useState } from 'react'
import Button from '../components/Button.jsx'
import { bookingMoney } from '../services/bookingFormat.js'
import { roomImageUrl } from '../services/roomImage.js'
import { ListFilters, ManagementTable } from './ManagementUI.jsx'
import { useAdminList, useAdminMutation } from './useAdminManagement.js'

const roomStatuses = [['available', 'Available'], ['maintenance', 'Maintenance']]

function RoomEditor({ room, types, onClose, onSaved }) {
  const { mutate, busy, error } = useAdminMutation()
  const endpoint = room ? '/admin/rooms/' + room.id : '/admin/rooms'
  async function save(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    if (await mutate(endpoint, room ? 'PATCH' : 'POST', body)) onSaved(room ? 'Room updated.' : 'Room added.')
  }
  async function upload(event) {
    event.preventDefault()
    if (await mutate(endpoint + '/image', 'POST', new FormData(event.currentTarget))) onSaved('Room image uploaded.')
  }

  return <section className="card admin-dashboard-panel management-editor" aria-labelledby="room-editor-heading">
    <h2 id="room-editor-heading">{room ? 'Edit room ' + room.room_number : 'Add room'}</h2>
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <form onSubmit={save}>
      <fieldset disabled={busy} className="management-fields">
        <label>Room number<input name="room_number" maxLength={20} required defaultValue={room?.room_number} /></label>
        <label>Room type<select name="type_id" required defaultValue={room?.type_id ?? ''}>
          <option value="" disabled>Select type</option>{types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
        </select></label>
        <label>Nightly rate (₹)<input name="price_per_night" type="number" min="0" max="99999999.99" step="0.01" required defaultValue={room?.price_per_night} /></label>
        <label>Capacity<input name="capacity" type="number" min="1" max="100" required defaultValue={room?.capacity ?? 2} /></label>
        <label>Status<select name="status" defaultValue={room?.status ?? 'available'}>{roomStatuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="management-wide">Amenities<input name="amenities" maxLength={1000} defaultValue={room?.amenities ?? ''} /></label>
        <label className="management-wide">Description<textarea name="description" maxLength={2000} rows={3} defaultValue={room?.description ?? ''} /></label>
      </fieldset>
      <div className="management-actions"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save room'}</Button><Button variant="outline" onClick={onClose} disabled={busy}>Close</Button></div>
    </form>
    {room && <form className="management-upload" onSubmit={upload}>
      {room.image && <img className="management-room-image" src={roomImageUrl(room.image)} alt={'Room ' + room.room_number} />}
      <label>Room image<input name="image" type="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} /></label>
      <small>JPEG, PNG or WebP. Maximum 2 MB and 4096 pixels per side.</small>
      <Button size="sm" type="submit" disabled={busy}>Upload image</Button>
    </form>}
  </section>
}

function RoomTypeEditor({ type, onClose, onSaved }) {
  const { mutate, busy, error } = useAdminMutation()
  async function save(event) {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    if (await mutate('/admin/room-types/' + type.id, 'PATCH', body)) onSaved('Room type updated.')
  }
  return <section className="card admin-dashboard-panel management-editor">
    <h2>Edit room type</h2>
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <form onSubmit={save}>
      <fieldset disabled={busy} className="management-fields">
        <label>Name<input name="name" required maxLength={100} defaultValue={type.name} /></label>
        <label className="management-wide">Description<textarea name="description" maxLength={2000} rows={3} defaultValue={type.description ?? ''} /></label>
      </fieldset>
      <div className="management-actions"><Button type="submit" disabled={busy}>Save room type</Button><Button variant="outline" onClick={onClose} disabled={busy}>Close</Button></div>
    </form>
  </section>
}

export default function AdminRoomsPage() {
  const list = useAdminList('/admin/rooms')
  const [editor, setEditor] = useState(list.search.has('new') ? { kind: 'room', value: null } : null)
  const [notice, setNotice] = useState('')
  const { mutate, busy, error } = useAdminMutation()
  const types = list.data?.room_types ?? []

  function saved(message) {
    setEditor(null)
    setNotice(message)
    list.reload()
  }
  async function remove(room) {
    if (!window.confirm('Delete room ' + room.room_number + '?')) return
    if (await mutate('/admin/rooms/' + room.id, 'DELETE')) saved('Room deleted.')
  }

  return <div className="admin-dashboard management-page">
    <div className="management-actions">
      <Button onClick={() => setEditor({ kind: 'room', value: null })} disabled={!types.length}>Add room</Button>
      {types.length > 0 && <label className="management-type-picker">Edit room type
        <select value={editor?.kind === 'type' ? editor.value.id : ''} onChange={(event) => {
          const type = types.find((item) => String(item.id) === event.target.value)
          if (type) setEditor({ kind: 'type', value: type })
        }}><option value="">Select type</option>{types.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select>
      </label>}
    </div>
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    {editor?.kind === 'room' && types.length > 0 && <RoomEditor key={editor.value?.id ?? 'new'} room={editor.value}
      types={types} onClose={() => setEditor(null)} onSaved={saved} />}
    {editor?.kind === 'type' && <RoomTypeEditor key={editor.value.id} type={editor.value} onClose={() => setEditor(null)} onSaved={saved} />}
    <ListFilters list={list} searchLabel="Room number or type" filters={[
      { name: 'status', label: 'Status', options: roomStatuses },
      { name: 'type_id', label: 'Room type', options: types.map(({ id, name }) => [id, name]) },
    ]} />
    <ManagementTable list={list} label="Rooms" empty="No rooms match these filters."
      columns={['Room', 'Type', 'Nightly rate', 'Capacity', 'Status', 'Actions']}>
      {(room) => <tr key={room.id}>
        <th scope="row">
          {room.image && <img className="management-room-thumbnail" src={roomImageUrl(room.image)} loading="lazy" alt="" />}
          {room.room_number}
        </th><td>{room.type_name ?? 'Unassigned'}</td>
        <td>{bookingMoney(room.price_per_night)}</td><td>{room.capacity}</td>
        <td>{roomStatuses.find(([status]) => status === room.status)?.[1] ?? 'Unknown'}</td>
        <td><div className="management-actions">
          <Button size="sm" variant="outline" onClick={() => setEditor({ kind: 'room', value: room })}>Edit</Button>
          {!Number(room.has_bookings) && <Button size="sm" variant="danger" disabled={busy} onClick={() => remove(room)}>Delete</Button>}
        </div></td>
      </tr>}
    </ManagementTable>
  </div>
}
