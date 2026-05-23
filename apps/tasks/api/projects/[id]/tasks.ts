import type { VercelResponse } from '@vercel/node'
import { prisma } from '@taskboard/db'
import { CreateTaskSchema } from '@taskboard/shared'
import { withAuth, notifyService, type AuthedRequest } from '../../../lib/auth-middleware'

export default withAuth(async (req: AuthedRequest, res: VercelResponse) => {
  const projectId = req.query.id as string

  // Verify caller is a project member
  const membership = await prisma.projectMember.findUnique({
    where: { userId_projectId: { userId: req.user.sub, projectId } },
  })
  if (!membership) {
    return res.status(403).json({ error: 'Not a member of this project' })
  }

  // GET /api/projects/:id/tasks
  if (req.method === 'GET') {
    const tasks = await prisma.task.findMany({
      where: { projectId },
      include: {
        assignee: { select: { id: true, name: true, avatarUrl: true } },
        _count: { select: { comments: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return res.status(200).json({ data: tasks })
  }

  // POST /api/projects/:id/tasks
  if (req.method === 'POST') {
    const parsed = CreateTaskSchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() })
    }

    const task = await prisma.task.create({
      data: { ...parsed.data, projectId },
      include: {
        assignee: { select: { id: true, name: true, avatarUrl: true } },
      },
    })

    notifyService({ type: 'task:created', projectId, payload: task })

    return res.status(201).json({ data: task })
  }

  return res.status(405).json({ error: 'Method not allowed' })
})
