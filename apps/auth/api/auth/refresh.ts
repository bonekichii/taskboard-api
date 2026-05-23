import type { VercelRequest, VercelResponse } from '@vercel/node'
import { prisma } from '@taskboard/db'
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../lib/jwt'

function parseCookies(cookieHeader: string): Record<string, string> {
  return Object.fromEntries(
    cookieHeader.split(';').map(c => c.trim().split('=').map(decodeURIComponent))
  )
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const cookies = parseCookies(req.headers.cookie ?? '')
  const incomingRefreshToken = cookies['refresh_token']

  if (!incomingRefreshToken) {
    return res.status(401).json({ error: 'No refresh token' })
  }

  let payload
  try {
    payload = verifyRefreshToken(incomingRefreshToken)
  } catch {
    return res.status(401).json({ error: 'Invalid or expired refresh token' })
  }

  // Verify token exists in DB (enables server-side revocation)
  const stored = await prisma.refreshToken.findUnique({
    where: { token: incomingRefreshToken },
  })

  if (!stored || stored.expiresAt < new Date()) {
    return res.status(401).json({ error: 'Refresh token revoked or expired' })
  }

  // Rotate: delete old, issue new
  await prisma.refreshToken.delete({ where: { token: incomingRefreshToken } })

  const newRefreshToken = signRefreshToken({ sub: payload.sub, email: payload.email })
  const newAccessToken  = signAccessToken({ sub: payload.sub, email: payload.email })

  await prisma.refreshToken.create({
    data: {
      token:     newRefreshToken,
      userId:    payload.sub,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  })

  res.setHeader('Set-Cookie', [
    `refresh_token=${newRefreshToken}; HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=${7 * 24 * 60 * 60}`,
  ])

  return res.status(200).json({
    data: { accessToken: newAccessToken, expiresIn: 900 },
  })
}
