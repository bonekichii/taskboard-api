import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getPusher, projectChannel } from '../lib/pusher'
import type { PusherEvent } from '@taskboard/shared'

/**
 * Internal endpoint — only called by other services (Tasks Service).
 * Authenticated via shared secret, not JWT.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Verify internal caller
  const secret = req.headers['x-internal-secret']
  if (secret !== process.env.INTERNAL_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' })
  }

  const { type, projectId, payload } = req.body as PusherEvent & { projectId: string }

  if (!type || !projectId || !payload) {
    return res.status(400).json({ error: 'Missing type, projectId, or payload' })
  }

  const pusher  = getPusher()
  const channel = projectChannel(projectId)

  await pusher.trigger(channel, type, payload)

  return res.status(200).json({ data: { triggered: true, channel, event: type } })
}
