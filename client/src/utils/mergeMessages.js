// Freshly loaded history plus what arrived live since. Older messages are dropped, not appended:
// after a long disconnect there may be a gap between them and the history.
export function mergeMessages(history, live, chatId) {
  const seen = new Set(history.map(m => m.id))
  const newest = history.at(-1)?.createdAt ?? ''
  return [...history, ...live.filter(m => m.chatId === chatId && !seen.has(m.id) && m.createdAt >= newest)]
}
