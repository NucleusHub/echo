// An async handler that throws would be an unhandled rejection and take the server down.
export const safe = fn => async (...args) => {
  try {
    await fn(...args)
  } catch (err) {
    console.error('[echo] socket handler failed:', err.message)
  }
}

export const args = (payload, ack) => [
  payload && typeof payload === 'object' ? payload : {},
  typeof ack === 'function' ? ack : () => {},
]
