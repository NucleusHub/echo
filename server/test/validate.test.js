import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkMessage, parseNewChat, isId, MessageError, MAX_TEXT } from '../services/validate.js'

const a = 'a'.repeat(24)
const b = 'b'.repeat(24)
const c = 'c'.repeat(24)
const send = (type, payload, senderId = a) => () => checkMessage({ type, payload, senderId })

test('a client cannot send a system notice, the server can', () => {
  assert.throws(send('system', { text: 'X made Y the group admin' }), MessageError)
  assert.doesNotThrow(send('system', { text: 'renamed' }, null))
})

test('text messages need a non-empty, bounded string', () => {
  assert.doesNotThrow(send('text', { text: 'hi' }))
  for (const payload of [{}, { text: '  ' }, { text: { $gt: '' } }, { text: 'x'.repeat(MAX_TEXT + 1) }]) {
    assert.throws(send('text', payload), MessageError)
  }
})

test('other payloads are size capped and must be objects', () => {
  assert.throws(send('orbit.file', { blob: 'x'.repeat(300_000) }), { status: 413 })
  assert.doesNotThrow(send('watchlist.item', { posterUrl: `data:image/jpeg;base64,${'x'.repeat(120_000)}` }))
  assert.throws(send('orbit.file', [1]), MessageError)
  assert.throws(send({}, {}), MessageError)
})

test('new chats are validated', () => {
  assert.deepEqual(parseNewChat({ members: [b] }, a), { kind: 'dm', title: '', members: [a, b] })
  assert.deepEqual(parseNewChat({ kind: 'group', title: ' t ', members: [b, c, a] }, a).members, [a, b, c])
  for (const body of [{ members: [] }, { members: [b, c] }, { kind: 'x', members: [b] }, { members: b }, { members: ['nope'] }, undefined]) {
    assert.throws(() => parseNewChat(body, a), MessageError)
  }
})

test('isId rejects anything but a 24 hex string', () => {
  assert.equal(isId(a), true)
  for (const v of [undefined, 1, {}, 'abc', `${a}0`]) assert.equal(isId(v), false)
})
