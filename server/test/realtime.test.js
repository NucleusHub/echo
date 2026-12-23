import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deliver } from '../realtime/rooms.js'
import { safe, args } from '../realtime/handlers.js'

function fakeIo() {
  const log = []
  return {
    log,
    to: room => ({ emit: (event) => log.push(['emit', room, event]) }),
    in: room => ({
      socketsJoin: r => log.push(['join', room, r]),
      socketsLeave: r => log.push(['leave', room, r]),
    }),
  }
}

test('a removed member is taken out of the chat room by the server', () => {
  const io = fakeIo()
  deliver(io, 'chat:removed', { chatId: 'c1', members: ['u1'] })
  assert.deepEqual(io.log[0], ['leave', 'user:u1', 'chat:c1'])
})

test('members of a new or changed chat are joined to its room', () => {
  const io = fakeIo()
  deliver(io, 'chat:upsert', { chat: { id: 'c1' }, members: ['u1'] })
  assert.deepEqual(io.log[0], ['join', 'user:u1', 'chat:c1'])
})

test('the sender gets no unread bump', () => {
  const io = fakeIo()
  deliver(io, 'message:new', { chatId: 'c1', members: ['u1', 'u2'], message: { senderId: 'u1' } })
  assert.deepEqual(io.log.filter(l => l[2] === 'unread:bump').map(l => l[1]), ['user:u2'])
})

test('a socket event without a payload or with a bogus ack cannot throw', async (t) => {
  t.mock.method(console, 'error', () => {})
  const [payload, ack] = args(undefined, 'not a function')
  assert.deepEqual(payload, {})
  assert.doesNotThrow(() => ack({ ok: true }))
  await assert.doesNotReject(safe(async () => { throw new Error('redis down') })())
})
