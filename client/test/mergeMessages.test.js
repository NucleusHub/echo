import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeMessages } from '../src/utils/mergeMessages.js'

const msg = (n, chatId = 'c') => ({ id: `m${n}`, chatId, createdAt: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString() })
const ids = list => list.map(m => m.id)

test('a message that arrives while history loads is kept once, at the end', () => {
  assert.deepEqual(ids(mergeMessages([msg(1), msg(2)], [msg(2), msg(3), msg(4, 'other')], 'c')), ['m1', 'm2', 'm3'])
})

test('after a reconnect, messages older than the history never land below it', () => {
  assert.deepEqual(ids(mergeMessages([msg(5), msg(6)], [msg(1), msg(2), msg(5)], 'c')), ['m5', 'm6'])
})

test('an empty history keeps what arrived live', () => {
  assert.deepEqual(ids(mergeMessages([], [msg(1)], 'c')), ['m1'])
})
