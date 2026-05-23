import type { VercelResponse } from '@vercel/node'
import { prisma } from '@taskboard/db'
import { CreateProjectSchema } from '@taskboard/shared'
import { withAuth, type AuthedRequest } from '../../lib/auth-middleware'

export default withAuth(async (req: AuthedRequest, res: VercelResponse) => {
  // GET /api/projects — list projects the current user is a member of
  if (req.method === 'GET') {
    const projects = await prisma.project.findMany({
      where: { members: { some: { userId: req.user.sub } } },
      include: {
        members: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
        _count: { select: { tasks: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return res.status(200).json({ data: projects })
  }

  // POST /api/projects — create a new project
  if (req.method === 'POST') {
    const parsed = CreateProjectSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() })
    }

    const project = await prisma.project.create({
      data: {
        name: parsed.data.name,
        members: {
          create: { userId: req.user.sub, role: 'OWNER' },
        },
      },
      include: {
        members: { include: { user: { select: { id: true, name: true, avatarUrl: true } } } },
      },
    })

    return res.status(201).json({ data: project })
  }

  return res.status(405).json({ error: 'Method not allowed' })
})
