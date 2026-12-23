export const userRoom = uid => `user:${uid}`
export const chatRoom = cid => `chat:${cid}`

// Fans a pub/sub event out to this server's sockets; room membership follows chat membership.
export function deliver(io, event, data) {
  switch (event) {
    case 'message:new':
      io.to(chatRoom(data.chatId)).emit('message:new', data.message)
      for (const uid of data.members) {
        if (data.message.senderId && uid === data.message.senderId) continue
        io.to(userRoom(uid)).emit('unread:bump', { chatId: data.chatId })
      }
      break
    case 'typing':
      io.to(chatRoom(data.chatId)).emit('typing', data)
      break
    case 'presence:update':
      io.emit('presence:update', data)
      break
    case 'chat:upsert':
      for (const uid of data.members) {
        io.in(userRoom(uid)).socketsJoin(chatRoom(data.chat.id))
        io.to(userRoom(uid)).emit('chat:upsert', data.chat)
      }
      break
    case 'chat:removed':
      for (const uid of data.members) {
        io.in(userRoom(uid)).socketsLeave(chatRoom(data.chatId))
        io.to(userRoom(uid)).emit('chat:removed', { chatId: data.chatId })
      }
      break
    default:
      break
  }
}
