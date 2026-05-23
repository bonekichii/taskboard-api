import type { VercelRequest, VercelResponse } from '@vercel/node'
import { prisma } from '@taskboard/db'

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
  const token = cookies['refresh_token']

  if (token) {
    // Best-effort delete — ignore if already gone
    await prisma.refreshToken.deleteMany({ where: { token } }).catch(() => {})
  }

  res.setHeader('Set-Cookie', [
    'refresh_token=; HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=0',
  ])

  return res.status(200).json({ data: { message: 'Logged out' } })
}
