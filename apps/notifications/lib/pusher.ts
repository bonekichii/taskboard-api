import Pusher from 'pusher'

// Singleton — safe to reuse across warm invocations
let _pusher: Pusher | null = null

export function getPusher(): Pusher {
  if (!_pusher) {
    _pusher = new Pusher({
      appId:   process.env.PUSHER_APP_ID!,
      key:     process.env.PUSHER_KEY!,
      secret:  process.env.PUSHER_SECRET!,
      cluster: process.env.PUSHER_CLUSTER!,
      useTLS:  true,
    })
  }
  return _pusher
}

/**
 * Each project gets its own private channel: private-project-{projectId}
 * Clients subscribe with Pusher.js and receive typed events.
 */
export function projectChannel(projectId: string) {
  return `private-project-${projectId}`
}
