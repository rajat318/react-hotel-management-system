import { date, ensure, today } from '../validation.js'

// Checkout is exclusive. A new stay may start on the previous checkout day.
export const occupied =
  "booking_status IN ('confirmed','completed') AND check_in<? AND check_out>?"
export const bookingConflict =
  'This room is already booked for your selected dates. Please choose another room or different dates.'

export function stayDates(input) {
  const check_in = date(input.check_in)
  const check_out = date(input.check_out)
  ensure(
    check_in < check_out,
    422,
    'INVALID_DATES',
    'Check-out must be after check-in.',
  )
  return { check_in, check_out }
}

export function requireCurrentStay(stay) {
  ensure(
    stay.check_in >= today(),
    422,
    'INVALID_DATES',
    'Check-in cannot be in the past.',
  )
}
