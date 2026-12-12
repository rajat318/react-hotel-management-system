import { useState } from 'react'
import Button from '../components/Button.jsx'
import { bookingDate } from '../services/bookingFormat.js'
import { ListFilters, ManagementTable } from './ManagementUI.jsx'
import { useAdminList, useAdminMutation } from './useAdminManagement.js'

const statuses = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']]
const labels = Object.fromEntries(statuses)

export default function AdminReviewsPage() {
  const list = useAdminList('/admin/reviews')
  const { mutate, busy, error } = useAdminMutation()
  const [notice, setNotice] = useState('')
  async function moderate(id, status) {
    setNotice('')
    if (await mutate('/admin/reviews/' + id, 'PATCH', { status })) {
      setNotice(status === 'approved' ? 'Review approved and published.' : 'Review rejected and hidden from the public site.')
      list.reload()
    }
  }

  return <div className="admin-dashboard management-page">
    {notice && <p role="status" className="alert alert-success">{notice}</p>}
    {error && <p role="alert" className="alert alert-danger">{error}</p>}
    <ListFilters list={list} searchLabel="Customer, room or review" filters={[{ name: 'status', label: 'Moderation status', options: statuses }]} />
    <ManagementTable list={list} label="Reviews" empty="No reviews match these filters."
      columns={['Review', 'Customer', 'Room', 'Rating', 'Comment', 'Date', 'Status', 'Actions']}>
      {(review) => <tr key={review.id}>
        <th scope="row">#{review.id}</th><td>{review.customer_name}</td><td>{review.room_number}</td>
        <td>{review.rating} / 5</td><td className="admin-review-comment">{review.comment || '—'}</td>
        <td>{bookingDate(review.created_at.slice(0, 10))}</td><td>{labels[review.status]}</td>
        <td><div className="management-actions">
          {review.status !== 'approved' && <Button size="sm" variant="success" disabled={busy} onClick={() => moderate(review.id, 'approved')}>Approve</Button>}
          {review.status !== 'rejected' && <Button size="sm" variant="danger" disabled={busy} onClick={() => moderate(review.id, 'rejected')}>Reject</Button>}
        </div></td>
      </tr>}
    </ManagementTable>
  </div>
}
