export class MessageError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export const MAX_TEXT = 10_000
// Room for a shared title whose custom poster is an inline data: URL.
export const MAX_PAYLOAD_BYTES = 256 * 1024
const MAX_TITLE = 100

export const isId = id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id)

const isPlainObject = v => !!v && typeof v === 'object' && !Array.isArray(v)

export function checkMessage({ type, payload, senderId }) {
  if (typeof type !== 'string') throw new MessageError('Invalid message type')
  // Only the server writes system notices; a client could spoof them.
  if (type === 'system' && senderId) throw new MessageError('Invalid message type', 403)
  if (!isPlainObject(payload)) throw new MessageError('Invalid payload')
  if (type === 'text') {
    if (typeof payload.text !== 'string' || !payload.text.trim()) throw new MessageError('Message is empty')
    if (payload.text.length > MAX_TEXT) throw new MessageError('Message is too long', 413)
  }
  if (Buffer.byteLength(JSON.stringify(payload)) > MAX_PAYLOAD_BYTES) {
    throw new MessageError('Message is too large', 413)
  }
}

export function parseNewChat(body, userId) {
  const { kind = 'dm', title = '', members = [] } = body || {}
  if (kind !== 'dm' && kind !== 'group') throw new MessageError('Invalid chat kind')
  if (!Array.isArray(members) || !members.every(isId)) throw new MessageError('Invalid members')
  const memberSet = [...new Set([String(userId), ...members])]
  if (kind === 'dm' && memberSet.length !== 2) throw new MessageError('A direct chat needs exactly one other person')
  return { kind, title: String(title).trim().slice(0, MAX_TITLE), members: memberSet }
}
