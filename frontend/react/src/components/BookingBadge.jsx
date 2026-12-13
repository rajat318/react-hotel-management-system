const labels = {
  confirmed: 'Confirmed', cancelled: 'Cancelled', completed: 'Completed',
  pending: 'Pending', paid: 'Paid', unverified: 'Unverified',
  not_applicable: 'Not Applicable',
}

export default function BookingBadge({ status }) {
  return <span className={'booking-badge booking-badge-' + status}>{labels[status] ?? 'Unknown'}</span>
}
