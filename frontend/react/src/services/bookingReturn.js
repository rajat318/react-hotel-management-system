// Rebuild a known booking route. Never navigate directly to router state.
export function bookingReturn(from) {
  if (typeof from !== 'string') return '/'
  const [path, search] = from.split('?')
  if (path === '/my-bookings') return path
  const checkout = path === '/checkout'
  const listing = path === '/rooms'
  if (!listing && !checkout && !/^\/rooms\/[1-9]\d*$/.test(path)) return '/'

  const fields = new URLSearchParams(search)
  const selection = new URLSearchParams()
  if (checkout) {
    const room = fields.get('room_id')
    if (!/^[1-9]\d*$/.test(room)) return '/'
    selection.set('room_id', room)
  }
  const start = fields.get('check_in')
  const end = fields.get('check_out')
  const guests = fields.get('guests')
  if (validDate(start) && validDate(end) && start < end) {
    selection.set('check_in', start)
    selection.set('check_out', end)
  } else if (checkout) return '/'
  if (/^[1-9]\d*$/.test(guests)) selection.set('guests', guests)
  else if (checkout) return '/'
  if (listing) {
    const type = fields.get('type')
    const price = fields.get('max_price')
    if (/^[1-9]\d*$/.test(type)) selection.set('type', type)
    if (/^\d+(?:\.\d{1,2})?$/.test(price)) selection.set('max_price', price)
    if (!selection.size) return '/'
  }
  return path + (selection.size ? '?' + selection : '')
}

function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
}
