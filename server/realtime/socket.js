import { Server } from 'socket.io'
import { parse as parseCookie } from 'cookie'
import { verifyToken } from '../middleware/auth.js'
import { profileRole } from '../core/server/auth.js'
import { disabledAppIdsForProfile } from '../core/server/appAccess.js'
import { userRoom, chatRoom, deliver } from './rooms.js'
import { safe, args } from './handlers.js'
import Chat from '../models/Chat.js'
import { createMessage, MessageError } from '../services/messageService.js'
import { isId } from '../services/validate.js'
import {
  sub,
  EVENT_CHANNEL,
  publishEvent,
  markOnline,
  markOffline,
  heartbeat,
  clearUnread,
} from './redis.js'

// Same fail-open rule as requireAppEnabled, which only covers HTTP.
async function echoDisabled(userId) {
  try {
    if (await profileRole(userId) === 'admin') return false
    return (await disabledAppIdsForProfile(userId)).has('echo')
  } catch {
    return false
  }
}

const sessionGone = err => err.message === 'Session expired or revoked' || /Token|JsonWebToken/.test(err.name)

// Gates every client-supplied chatId; a malformed id counts as not a member.
const isMember = (chatId, userId) =>
  Chat.exists({ _id: chatId, members: userId }).then(Boolean).catch(() => false)

export function initSocket(httpServer) {
  const io = new Server(httpServer, {
    path: '/api/echo/socket.io',
    cors: { origin: true, credentials: true },
  })

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookie(socket.handshake.headers.cookie || '')
      const profile = await verifyToken(cookies.nucleus_token)
      socket.data.userId = profile.profileId
      socket.data.token = cookies.nucleus_token
      if (!socket.data.userId) throw new Error('no id in token')
      if (await echoDisabled(socket.data.userId)) throw new Error('app disabled')
      next()
    } catch {
      next(new Error('unauthorized'))
    }
  })

  io.on('connection', socket => {
    const userId = String(socket.data.userId)
    socket.join(userRoom(userId))

    // Handlers go on before any await: events sent right after connect must not be dropped.
    const on = (event, fn) => socket.on(event, safe((payload, ack) => fn(...args(payload, ack))))

    on('message:send', async (payload, ack) => {
      try {
        const msg = await createMessage({
          chatId: payload.chatId,
          senderId: userId,
          type: payload.type || 'text',
          payload: payload.payload || {},
        })
        ack({ ok: true, message: msg })
      } catch (err) {
        const status = err instanceof MessageError ? err.status : 500
        ack({ ok: false, error: err.message, status })
      }
    })

    // Gate on membership so non-members can't inject spoofed typing events.
    on('typing:start', async ({ chatId }) => {
      if (await isMember(chatId, userId)) await publishEvent('typing', { chatId, userId, typing: true })
    })
    on('typing:stop', async ({ chatId }) => {
      if (await isMember(chatId, userId)) await publishEvent('typing', { chatId, userId, typing: false })
    })

    on('chat:read', async ({ chatId }) => {
      if (!isId(chatId)) return
      await clearUnread(userId, chatId)
      io.to(userRoom(userId)).emit('unread:update', { chatId, count: 0 })
    })

    // Membership check: otherwise any socket could join an arbitrary room.
    on('chat:join', async ({ chatId }) => {
      if (await isMember(chatId, userId)) socket.join(chatRoom(chatId))
    })
    on('chat:leave', ({ chatId }) => socket.leave(chatRoom(chatId)))

    const hb = setInterval(safe(async () => {
      await verifyToken(socket.data.token).catch(err => {
        if (sessionGone(err)) socket.disconnect(true)
      })
      if (socket.connected) await heartbeat(userId)
    }), 30_000)

    const online = safe(async () => {
      if ((await markOnline(userId)) === 1) await publishEvent('presence:update', { userId, online: true })
    })()

    socket.on('disconnect', safe(async () => {
      clearInterval(hb)
      await online
      if (!(await markOffline(userId))) await publishEvent('presence:update', { userId, online: false })
    }))

    safe(async () => {
      const chats = await Chat.find({ members: userId }).select('_id').lean()
      chats.forEach(c => socket.join(chatRoom(c._id)))
    })()
  })

  sub.subscribe(EVENT_CHANNEL, err => {
    if (err) console.error('[echo] failed to subscribe:', err.message)
  })
  sub.on('message', (channel, raw) => {
    if (channel !== EVENT_CHANNEL) return
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      return
    }
    safe(() => deliver(io, parsed.event, parsed.data))()
  })

  return io
}
