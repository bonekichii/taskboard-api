import type { VercelRequest, VercelResponse } from '@vercel/node'
import jwt from 'jsonwebtoken'
import type { TokenPayload } from '@taskboard/shared'

export interface AuthedRequest extends VercelRequest {
  user: TokenPayload
}

type Handler = (req: AuthedRequest, res: VercelResponse) => Promise<void | VercelResponse>

export function withAuth(handler: Handler) {
  return async (req: VercelRequest, res: VercelResponse) => {
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing authorization header' })
    }

    const token = authHeader.slice(7)
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET!) as TokenPayload
      ;(req as AuthedRequest).user = payload
      return handler(req as AuthedRequest, res)
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token' })
    }
  }
}

export function notifyService(event: object) {
  const url = process.env.NOTIFICATIONS_SERVICE_URL
  if (!url) return

  // Fire-and-forget — don't await, don't block the response
  fetch(`${url}/api/notify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-internal-secret': process.env.INTERNAL_SECRET!,
    },
    body: JSON.stringify(event),
  }).catch(() => {/* swallow — notification failures are non-critical */})
}
