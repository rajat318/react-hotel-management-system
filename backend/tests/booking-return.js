import test from 'node:test'
import assert from 'node:assert/strict'
import { bookingReturn } from '../../frontend/react/src/services/bookingReturn.js'

test('only local booking selections may override the homepage', () => {
  for (const value of [
    undefined,
    {},
    'https://example.invalid',
    '//example.invalid',
    '/admin/dashboard',
    '/rooms/1/../admin',
    '/rooms/%2Fadmin',
    '/checkout?room_id=2',
    '/login',
  ]) {
    assert.equal(bookingReturn(value), '/')
  }
  assert.equal(bookingReturn('/rooms/12?next=//example.invalid'), '/rooms/12')
  assert.equal(bookingReturn('/rooms'), '/')
  assert.equal(
    bookingReturn('/rooms?type=2&guests=3&next=//example.invalid'),
    '/rooms?guests=3&type=2',
  )
  const checkout =
    '/checkout?room_id=1&check_in=2031-01-01&check_out=2031-01-02&guests=2'
  assert.equal(bookingReturn(checkout + '&request_key=ignored'), checkout)
  assert.equal(bookingReturn(checkout.replace('01-02', '01-01')), '/')
})
