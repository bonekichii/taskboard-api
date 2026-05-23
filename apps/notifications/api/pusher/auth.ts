import type { VercelRequest, VercelResponse } from '@vercel/node'
import jwt from 'jsonwebtoken'
import { getPusher } from '../../lib/pusher'
import type { TokenPayload } from '@taskboard/shared'

/**
 * Pusher private channel authentication.
 * Called by the Pusher JS SDK before subscribing to a private-* channel.
 * We verify the user's JWT then check they're actually a project member.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // Verify JWT
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing authorization header' })
  }

  let user: TokenPayload
  try {
    user = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET!) as TokenPayload
  } catch {
    return res.status(401).json({ error: 'Invalid token' })
  }

  const { socket_id, channel_name } = req.body as {
    socket_id: string
    channel_name: string
  }

  // channel_name = "private-project-{projectId}"
  const projectId = channel_name.replace('private-project-', '')

  // Lazy-import DB to keep cold starts fast on the auth endpoint
  const { prisma } = await import('@taskboard/db')
  const member = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId: user.sub, projectId } },
  })

  if (!member) {
    return res.status(403).json({ error: 'Not a member of this project' })
  }

  const pusher = getPusher()
  const auth = pusher.authorizeChannel(socket_id, channel_name, {
    user_id: user.sub,
    user_info: { email: user.email },
  })

  return res.status(200).json(auth)
}
